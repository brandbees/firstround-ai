import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const reviewSchema = z.object({
  managerRank: z.number().int().min(1).max(99).nullable(),
  managerNote: z.string().trim().max(400),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const interview = await prisma.interviewSession.findUnique({
    where: { id },
    include: { candidate: { include: { role: true } }, score: true },
  });
  if (!interview || interview.candidate.role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Scorecard not found" }, { status: 404 });
  }

  const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a rank from 1 to 99, or leave it blank." }, { status: 400 });
  }

  const managerNote = parsed.data.managerNote || null;
  await prisma.interviewScore.upsert({
    where: { sessionId: interview.id },
    update: {
      managerRank: parsed.data.managerRank,
      managerNote,
    },
    create: {
      sessionId: interview.id,
      managerRank: parsed.data.managerRank,
      managerNote,
    },
  });
  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: "interview.manager_review",
      entity: interview.id,
    },
  });

  return NextResponse.json({
    ok: true,
    managerRank: parsed.data.managerRank,
    managerNote: managerNote ?? "",
  });
}
