import { prisma } from "@/lib/prisma";
import { readApplySession } from "@/lib/apply-cookie";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

export async function loadOpenRole(slug: string) {
  if (!slug || slug === SEED_ROLE_SLUG) return null;
  const role = await prisma.role.findUnique({
    where: { slug },
    include: { idealProfile: true },
  });
  if (!role || role.status !== "open") return null;
  return role;
}

export async function loadApplyCandidate(slug: string) {
  const role = await loadOpenRole(slug);
  if (!role) return null;
  const session = await readApplySession(slug);
  if (!session) return { role, candidate: null };
  const candidate = await prisma.candidate.findFirst({
    where: { id: session.candidateId, roleId: role.id },
    include: {
      schedules: { orderBy: { scheduledAt: "desc" }, take: 1 },
      sessions: {
        where: { status: { in: ["completed", "expired"] } },
        orderBy: { endedAt: "desc" },
        take: 1,
      },
    },
  });
  return { role, candidate };
}

export async function loadCandidateForRole(roleId: string, candidateId: string) {
  if (!candidateId) return null;
  return prisma.candidate.findFirst({
    where: { id: candidateId, roleId },
    include: {
      schedules: { orderBy: { scheduledAt: "desc" }, take: 1 },
      sessions: {
        where: { status: { in: ["completed", "expired"] } },
        orderBy: { endedAt: "desc" },
        take: 1,
      },
    },
  });
}

export function candidateReady(candidate: {
  consentAt: Date | null;
  cvFileUrl: string | null;
} | null) {
  return Boolean(candidate?.consentAt && candidate.cvFileUrl);
}

export function candidateInterviewDone(candidate: { sessions?: { id: string }[] } | null) {
  return Boolean(candidate?.sessions?.length);
}
