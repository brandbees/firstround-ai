import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readApplySession } from "@/lib/apply-cookie";

export async function canAccessInterview(sessionId: string) {
  const interview = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { candidate: { include: { role: true } } },
  });
  if (!interview) return { interview: null, allowed: false };

  const manager = await auth();
  if (manager?.user?.id) {
    return { interview, allowed: interview.candidate.role.ownerId === manager.user.id };
  }

  const apply = await readApplySession();
  if (apply && interview.candidateId === apply.candidateId) {
    return { interview, allowed: true };
  }

  return { interview, allowed: false };
}
