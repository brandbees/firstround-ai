import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, ownerId: true, slug: true, status: true },
  });
  if (!role || role.ownerId !== session.user.id || role.slug === SEED_ROLE_SLUG) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  await prisma.role.update({
    where: { id: role.id },
    data: { status: "closed" },
  });
  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: "role.close",
      entity: role.id,
    },
  });

  return NextResponse.json({ ok: true });
}
