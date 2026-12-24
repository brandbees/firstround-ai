import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasInterviewPack, jdFrom } from "@/lib/role-view";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    include: { idealProfile: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }
  if (role.slug === SEED_ROLE_SLUG) {
    return NextResponse.json({ error: "This sample role cannot be opened" }, { status: 400 });
  }

  const jd = jdFrom(role.idealProfile?.jdJson);
  if (
    jd.duties.length < 1 ||
    !hasInterviewPack(role.idealProfile?.interviewScriptJson, role.idealProfile?.rubricJson)
  ) {
    return NextResponse.json(
      { error: "Save the JD and build questions before opening this role" },
      { status: 400 },
    );
  }

  await prisma.role.update({
    where: { id: role.id },
    data: { status: "open" },
  });
  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: "role.open",
      entity: role.id,
    },
  });

  return NextResponse.json({ ok: true, slug: role.slug });
}
