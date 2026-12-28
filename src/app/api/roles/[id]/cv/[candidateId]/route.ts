import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readCandidateCv } from "@/lib/cv-store";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string; candidateId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id, candidateId } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, ownerId: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, roleId: role.id },
    select: { cvFileUrl: true, name: true },
  });
  const file = await readCandidateCv(candidate?.cvFileUrl);
  if (!candidate || !file) {
    return NextResponse.json({ error: "PDF not found" }, { status: 404 });
  }

  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${candidate.name.replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "cv"}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
