import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { linkedinModuleEnabled, unipileApiConfigured } from "@/lib/unipile/config";

/**
 * Every LinkedIn route starts here. The module switch is a hard gate: with the
 * flag off nothing calls Unipile and no redirect is issued.
 */
export function moduleGate(options: { requireApi?: boolean } = {}): NextResponse | null {
  if (!linkedinModuleEnabled()) {
    return NextResponse.json(
      { error: "The LinkedIn integration is switched off on this environment" },
      { status: 503 },
    );
  }
  if (options.requireApi !== false && !unipileApiConfigured()) {
    return NextResponse.json({ error: "Unipile is not configured on the server" }, { status: 503 });
  }
  return null;
}

/** Recruiter isolation: an account is only visible to the user who claimed it. */
export async function loadOwnedAccount(accountId: string, ownerId: string) {
  const account = await prisma.linkedInAccount.findUnique({ where: { id: accountId } });
  if (!account || account.ownerId !== ownerId) return null;
  return account;
}

type AccountRow = {
  id: string;
  unipileAccountId: string | null;
  displayName: string;
  profileUrl: string | null;
  status: string;
  isLocked: boolean;
  connectedAt: Date | null;
  lastSyncedAt: Date | null;
  lastError: string | null;
  pausedAt: Date | null;
  pauseReason: string | null;
  productsJson: unknown;
  createdAt: Date;
};

export type ClientAccount = {
  id: string;
  unipileAccountId: string | null;
  displayName: string;
  profileUrl: string | null;
  status: string;
  isLocked: boolean;
  connectedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  pausedAt: string | null;
  pauseReason: string | null;
  products: Record<string, string>;
  createdAt: string;
};

function productMap(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "string") out[key] = item;
  }
  return out;
}

/** Safe shape for the browser: identifiers and status only, no vendor secrets. */
export function toClientAccount(account: AccountRow): ClientAccount {
  return {
    id: account.id,
    unipileAccountId: account.unipileAccountId,
    displayName: account.displayName,
    profileUrl: account.profileUrl,
    status: account.status,
    isLocked: account.isLocked,
    connectedAt: account.connectedAt?.toISOString() ?? null,
    lastSyncedAt: account.lastSyncedAt?.toISOString() ?? null,
    lastError: account.lastError,
    pausedAt: account.pausedAt?.toISOString() ?? null,
    pauseReason: account.pauseReason,
    products: productMap(account.productsJson),
    createdAt: account.createdAt.toISOString(),
  };
}
