import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { loadScorecards } from "@/lib/scorecard-query";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, ownerId: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const payload = await loadScorecards(role.id, {
    q: url.searchParams.get("q"),
    status: url.searchParams.get("status"),
    score: url.searchParams.get("score"),
    page: url.searchParams.get("page"),
  });
  return NextResponse.json(payload);
}
