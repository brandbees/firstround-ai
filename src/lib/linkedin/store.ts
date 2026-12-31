import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isMaskedName, readProfileIdentity, type SearchUser } from "@/lib/unipile/types";

type SourcedRow = {
  id: string;
  name: string;
  headline: string | null;
  location: string | null;
  profileUrl: string;
  publicIdentifier: string | null;
  fitScore: number | null;
  fitEvidenceJson: unknown;
  status: string;
  profileFetchedAt: Date | null;
  createdAt: Date;
};

export type ClientSourced = {
  id: string;
  name: string;
  headline: string | null;
  location: string | null;
  profileUrl: string;
  publicIdentifier: string | null;
  fitScore: number | null;
  fitSummary: string | null;
  status: string;
  hasProfile: boolean;
};

export function toClientSourced(row: SourcedRow): ClientSourced {
  const evidence = row.fitEvidenceJson as { summary?: unknown } | null;
  return {
    id: row.id,
    name: row.name,
    headline: row.headline,
    location: row.location,
    profileUrl: row.profileUrl,
    publicIdentifier: row.publicIdentifier,
    fitScore: row.fitScore,
    fitSummary: typeof evidence?.summary === "string" ? evidence.summary : null,
    status: row.status,
    hasProfile: Boolean(row.profileFetchedAt),
  };
}

/**
 * Stores one search page. A person already sourced for this role keeps their
 * status and score — re-running the same search must not reset a recruiter's
 * keep/reject decision.
 */
export async function storeSearchPage(input: {
  roleId: string;
  accountId: string;
  runId: string;
  users: SearchUser[];
}): Promise<ClientSourced[]> {
  const stored: ClientSourced[] = [];
  for (const user of input.users) {
    const row = await prisma.sourcedCandidate.upsert({
      where: { roleId_providerUserId: { roleId: input.roleId, providerUserId: user.id } },
      update: {
        name: user.name,
        headline: user.headline,
        location: user.location,
        profileUrl: user.profileUrl,
        publicIdentifier: user.publicIdentifier,
        accountId: input.accountId,
      },
      create: {
        roleId: input.roleId,
        accountId: input.accountId,
        searchRunId: input.runId,
        providerUserId: user.id,
        name: user.name,
        headline: user.headline,
        location: user.location,
        profileUrl: user.profileUrl,
        publicIdentifier: user.publicIdentifier,
        status: "new",
      },
    });
    stored.push(toClientSourced(row));
  }
  return stored;
}

export async function storeProfile(candidateId: string, profile: unknown) {
  const identity = readProfileIdentity(profile);
  return prisma.sourcedCandidate.update({
    where: { id: candidateId },
    data: {
      profileJson: JSON.parse(JSON.stringify(profile ?? {})) as Prisma.InputJsonValue,
      profileFetchedAt: new Date(),
      // Search results mask out-of-network names; the profile carries the real one.
      ...(identity.name && !isMaskedName(identity.name) ? { name: identity.name } : {}),
      ...(identity.headline ? { headline: identity.headline } : {}),
      ...(identity.location ? { location: identity.location } : {}),
      ...(identity.publicIdentifier ? { publicIdentifier: identity.publicIdentifier } : {}),
    },
  });
}

/** Sourced people whose name is still masked and whose profile was never fetched. */
export async function listCandidatesNeedingNames(roleId: string, limit: number) {
  const rows = await prisma.sourcedCandidate.findMany({
    where: { roleId, profileFetchedAt: null },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.filter((row) => isMaskedName(row.name)).slice(0, limit);
}
