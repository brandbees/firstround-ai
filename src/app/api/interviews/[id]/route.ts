import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteInterviewAudio } from "@/lib/audio-store";
import { prisma } from "@/lib/prisma";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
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

  await deleteInterviewAudio(interview.id, interview.audioUrl);
  await prisma.interviewSession.delete({ where: { id: interview.id } });
  const remaining = await prisma.interviewSession.count({
    where: { candidateId: interview.candidateId },
  });
  await prisma.candidate.update({
    where: { id: interview.candidateId },
    data: { fitScore: null, retryAllowed: remaining === 0 ? false : interview.candidate.retryAllowed },
  });

  return NextResponse.json({ ok: true, roleId: interview.roleId });
}
