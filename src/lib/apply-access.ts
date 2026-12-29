import { prisma } from "@/lib/prisma";
import { readApplySession } from "@/lib/apply-cookie";
import { decodeInviteToken, inviteIsActive } from "@/lib/invite";
import { candidateSpoke } from "@/lib/score";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

const candidateInclude = {
  schedules: { orderBy: { scheduledAt: "desc" as const }, take: 1 },
  sessions: {
    where: { status: { in: ["completed" as const, "expired" as const] } },
    orderBy: { endedAt: "desc" as const },
    take: 5,
    select: { id: true, transcriptJson: true, audioUrl: true },
  },
};

export async function loadOpenRole(slug: string) {
  if (!slug || slug === SEED_ROLE_SLUG) return null;
  const role = await prisma.role.findUnique({
    where: { slug },
    include: { idealProfile: true },
  });
  if (!role || role.status !== "open") return null;
  return role;
}

async function candidateFromInvite(roleId: string, slug: string, token: string) {
  const parsed = decodeInviteToken(token, slug);
  if (!parsed) return null;
  const candidate = await prisma.candidate.findFirst({
    where: { id: parsed.candidateId, roleId },
    include: candidateInclude,
  });
  if (!candidate || candidate.inviteNonce !== parsed.nonce || !inviteIsActive(candidate)) {
    return null;
  }
  return candidate;
}

export async function loadApplyCandidate(slug: string, inviteToken?: string | null) {
  const role = await loadOpenRole(slug);
  if (!role) return null;

  const token = inviteToken?.trim() || "";
  if (!token) return { role, candidate: null, inviteInvalid: false };

  const invited = await candidateFromInvite(role.id, slug, token);
  return { role, candidate: invited, inviteInvalid: !invited };
}

export async function loadApplySessionCandidate(slug: string) {
  const role = await loadOpenRole(slug);
  if (!role) return null;

  const session = await readApplySession(slug);
  if (!session) return { role, candidate: null };
  const candidate = await prisma.candidate.findFirst({
    where: { id: session.candidateId, roleId: role.id },
    include: candidateInclude,
  });
  if (!candidate || !inviteIsActive(candidate)) {
    return { role, candidate: null };
  }
  return { role, candidate };
}

export async function loadCandidateForRole(roleId: string, candidateId: string) {
  if (!candidateId) return null;
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, roleId },
    include: candidateInclude,
  });
  if (!candidate || !inviteIsActive(candidate)) return null;
  return candidate;
}

export function candidateReady(candidate: {
  consentAt: Date | null;
  cvFileUrl: string | null;
} | null) {
  return Boolean(candidate?.consentAt && candidate.cvFileUrl);
}

export function candidateInterviewDone(
  candidate: {
    retryAllowed?: boolean;
    sessions?: { transcriptJson?: unknown }[];
  } | null,
) {
  if (!candidate || candidate.retryAllowed) return false;
  return Boolean(candidate.sessions?.some((session) => candidateSpoke(session.transcriptJson)));
}

export function candidateSavedCall(
  candidate: { sessions?: { transcriptJson?: unknown; audioUrl?: string | null }[] } | null,
) {
  const spoken = candidate?.sessions?.find((session) => candidateSpoke(session.transcriptJson));
  return {
    hasAudio: Boolean(spoken?.audioUrl),
    hasTranscript: Boolean(spoken),
  };
}
