import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const interview = await prisma.interviewSession.findUnique({
    where: { id },
    include: { candidate: { include: { role: true } } },
  });
  if (!interview || interview.candidate.role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Scorecard not found" }, { status: 404 });
  }

  await prisma.candidate.update({
    where: { id: interview.candidateId },
    data: { retryAllowed: true },
  });
  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: "candidate.retry_allowed",
      entity: interview.candidateId,
    },
  });

  return NextResponse.json({ ok: true });
}
