import { prisma } from "@/lib/prisma";
import { getUserProfile } from "@/lib/unipile/profiles";
import { isMaskedName } from "@/lib/unipile/types";
import { pauseAccountIfVendorFailed } from "./health";
import { listCandidatesNeedingNames, storeProfile } from "./store";
import { countToday, dailyProfileCap, recordOperation } from "./usage";

/**
 * LinkedIn counts profile reads as sensitive data: a burst is what gets an
 * account restricted, so each read is spaced out and capped well below the
 * vendor limit.
 */
const PROFILE_GAP_MS = 5000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorCode(error: unknown) {
  if (error && typeof error === "object" && "type" in error) {
    return String((error as { type?: unknown }).type ?? "profile_failed");
  }
  return "profile_failed";
}

export type ResolveNamesResult =
  | { ok: false; reason: "not_found" }
  | { ok: true; attempted: number; resolved: number; remaining: number; stopped: string | null };

/**
 * LinkedIn hides out-of-network names in search results ("LinkedIn Member").
 * The full profile endpoint returns the real name, so this walks the masked
 * rows, reads each profile once and stores the identity on the candidate.
 */
export async function resolveCandidateNames(input: {
  roleId: string;
  ownerId: string;
  limit: number;
}): Promise<ResolveNamesResult> {
  const role = await prisma.role.findUnique({ where: { id: input.roleId } });
  if (!role || role.ownerId !== input.ownerId) return { ok: false, reason: "not_found" };

  const pending = await listCandidatesNeedingNames(input.roleId, input.limit);
  let attempted = 0;
  let resolved = 0;
  let stopped: string | null = null;

  for (const row of pending) {
    if (attempted > 0) await sleep(PROFILE_GAP_MS);
    const account = await prisma.linkedInAccount.findUnique({ where: { id: row.accountId } });
    if (
      !account?.unipileAccountId ||
      account.status !== "running" ||
      account.isLocked ||
      account.pausedAt
    ) {
      stopped = "account_unavailable";
      break;
    }

    const used = await countToday(account.id, "profile");
    if (used >= dailyProfileCap()) {
      stopped = "daily_cap";
      break;
    }

    attempted += 1;
    try {
      const profile = await getUserProfile({
        accountId: account.unipileAccountId,
        userId: row.providerUserId,
      });
      const updated = await storeProfile(row.id, profile);
      await recordOperation(account.id, "profile");
      if (!isMaskedName(updated.name)) resolved += 1;
    } catch (error) {
      stopped = errorCode(error);
      await pauseAccountIfVendorFailed(account.id, error);
      break;
    }
  }

  return {
    ok: true,
    attempted,
    resolved,
    remaining: Math.max(pending.length - attempted, 0),
    stopped,
  };
}
