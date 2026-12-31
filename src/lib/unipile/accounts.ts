import { prisma } from "@/lib/prisma";
import { unipileFetch } from "./client";
import { UnipileError } from "./errors";
import { mapVendorStatus, readAccount, type VendorAccount } from "./types";

export async function listVendorAccounts(): Promise<VendorAccount[]> {
  const data = await unipileFetch<{ data?: unknown[] }>({
    path: "/accounts/",
    query: { provider: "linkedin", limit: 100 },
  });
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows.map(readAccount).filter((item): item is VendorAccount => item !== null);
}

export async function getVendorAccount(accountId: string): Promise<VendorAccount> {
  const data = await unipileFetch<unknown>({ path: `/accounts/${accountId}` });
  const account = readAccount(data);
  if (!account) {
    throw new UnipileError({
      status: 502,
      type: "api/internal_error",
      detail: "Unexpected account payload",
    });
  }
  return account;
}

export async function deleteVendorAccount(accountId: string) {
  await unipileFetch<void>({ method: "DELETE", path: `/accounts/${accountId}`, retry: false });
}

function localFields(vendor: VendorAccount) {
  return {
    displayName: vendor.name ?? "LinkedIn account",
    status: mapVendorStatus(vendor.status),
    isLocked: vendor.isLocked,
    productsJson: vendor.products ? { ...vendor.products } : undefined,
    lastSyncedAt: new Date(),
  };
}

/** Refreshes an existing local row from a fresh vendor snapshot. */
export async function applyVendorSnapshot(localId: string, vendor: VendorAccount) {
  const status = mapVendorStatus(vendor.status);
  const pauseFromVendor = status === "disconnected" || status === "errored";
  return prisma.linkedInAccount.update({
    where: { id: localId },
    data: {
      ...localFields(vendor),
      ...(pauseFromVendor ? { pausedAt: new Date(), pauseReason: "vendor" } : {}),
    },
  });
}

export type ClaimResult =
  | { ok: true; account: { id: string } }
  | { ok: false; reason: "conflict" | "already_claimed" };

/**
 * Attaches a Unipile account to a recruiter. Only call this after a single-use
 * auth state has been consumed — the caller passes the state id it consumed.
 */
export async function claimVendorAccount(input: {
  vendor: VendorAccount;
  ownerId: string;
  authStateId: string;
}): Promise<ClaimResult> {
  const existing = await prisma.linkedInAccount.findUnique({
    where: { unipileAccountId: input.vendor.id },
  });

  if (existing?.ownerId && existing.ownerId !== input.ownerId) {
    return { ok: false, reason: "conflict" };
  }

  try {
    const account = existing
      ? await prisma.linkedInAccount.update({
          where: { id: existing.id },
          data: {
            ...localFields(input.vendor),
            ownerId: input.ownerId,
            claimedViaStateId: input.authStateId,
            connectedAt: existing.connectedAt ?? new Date(),
            disconnectedAt: null,
            lastError: null,
          },
        })
      : await prisma.linkedInAccount.create({
          data: {
            ...localFields(input.vendor),
            unipileAccountId: input.vendor.id,
            linkedinMemberId: input.vendor.memberId,
            ownerId: input.ownerId,
            claimedViaStateId: input.authStateId,
            connectedAt: new Date(),
          },
        });

    await prisma.linkedInAuthState.update({
      where: { id: input.authStateId },
      data: { claimedAccountId: account.id },
    });

    return { ok: true, account };
  } catch {
    // Unique violation on claimedViaStateId: this state already claimed a row.
    return { ok: false, reason: "already_claimed" };
  }
}

/**
 * Stores an account we could not attribute to a recruiter (webhook arrived
 * without a valid state). It stays invisible to every recruiter until an
 * operator resolves it.
 */
export async function upsertUnclaimedAccount(vendor: VendorAccount) {
  const existing = await prisma.linkedInAccount.findUnique({
    where: { unipileAccountId: vendor.id },
  });
  if (existing) {
    return prisma.linkedInAccount.update({
      where: { id: existing.id },
      data: { ...localFields(vendor), lastEventAt: new Date() },
    });
  }
  return prisma.linkedInAccount.create({
    data: {
      ...localFields(vendor),
      unipileAccountId: vendor.id,
      linkedinMemberId: vendor.memberId,
      ownerId: null,
      lastEventAt: new Date(),
    },
  });
}

/** Applies a status-only webhook event to the row we already hold. */
export async function updateLocalStatus(input: {
  unipileAccountId: string;
  status?: string | null;
  isLocked?: boolean;
  removed?: boolean;
  lastError?: string | null;
}) {
  const existing = await prisma.linkedInAccount.findUnique({
    where: { unipileAccountId: input.unipileAccountId },
  });
  if (!existing) return null;

  const status = input.removed
    ? ("removed" as const)
    : input.status !== undefined
      ? mapVendorStatus(input.status)
      : undefined;
  const pauseFromVendor = status === "disconnected" || status === "errored";
  const resumeVendorPause = status === "running" && existing.pauseReason === "vendor";

  return prisma.linkedInAccount.update({
    where: { id: existing.id },
    data: {
      lastEventAt: new Date(),
      ...(status ? { status } : {}),
      ...(input.isLocked !== undefined ? { isLocked: input.isLocked } : {}),
      ...(input.lastError !== undefined ? { lastError: input.lastError } : {}),
      ...(input.removed ? { disconnectedAt: new Date() } : {}),
      ...(pauseFromVendor
        ? { pausedAt: existing.pausedAt ?? new Date(), pauseReason: existing.pauseReason ?? "vendor" }
        : {}),
      ...(resumeVendorPause ? { pausedAt: null, pauseReason: null } : {}),
    },
  });
}
