import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import {
  claimVendorAccount,
  getVendorAccount,
  updateLocalStatus,
  upsertUnclaimedAccount,
} from "@/lib/unipile/accounts";
import { consumeAuthState } from "@/lib/unipile/auth";
import type { VendorAccount, WebhookEvent } from "@/lib/unipile/types";

export type HandleResult = "processed" | "ignored";

function vendorLite(event: WebhookEvent): VendorAccount {
  return {
    id: event.accountId ?? "",
    name: event.accountName,
    status: null,
    isLocked: false,
    products: null,
    memberId: null,
  };
}

/** Prefer a fresh snapshot; fall back to what the event carries. */
async function vendorSnapshot(event: WebhookEvent): Promise<VendorAccount> {
  if (!event.accountId) return vendorLite(event);
  try {
    return await getVendorAccount(event.accountId);
  } catch {
    return vendorLite(event);
  }
}

async function mergeProductStatus(accountId: string, product: string, status: string) {
  const existing = await prisma.linkedInAccount.findUnique({ where: { unipileAccountId: accountId } });
  if (!existing) return;
  const current =
    existing.productsJson && typeof existing.productsJson === "object" && !Array.isArray(existing.productsJson)
      ? { ...(existing.productsJson as Record<string, unknown>) }
      : {};
  current[product] = status;
  await prisma.linkedInAccount.update({
    where: { id: existing.id },
    data: {
      productsJson: JSON.parse(JSON.stringify(current)) as Prisma.InputJsonValue,
      lastEventAt: new Date(),
    },
  });
}

export async function handleWebhookEvent(event: WebhookEvent): Promise<HandleResult> {
  const accountId = event.accountId;

  if (event.type === "account.add" || event.type === "account.reconnect") {
    if (!accountId) return "ignored";
    const vendor = await vendorSnapshot(event);

    if (!event.state) {
      const account = await upsertUnclaimedAccount(vendor);
      await writeAudit({
        actor: "unipile-webhook",
        actorType: "webhook",
        action: "linkedin.account.unclaimed",
        entity: "LinkedInAccount",
        entityId: account.id,
        meta: { eventType: event.type },
      });
      return "processed";
    }

    const state = await consumeAuthState({ nonce: event.state, source: "webhook" });
    if (!state) {
      // Most likely the callback consumed the state first. Make sure the row
      // exists, but never re-map ownership from a webhook.
      await upsertUnclaimedAccount(vendor);
      return "processed";
    }

    const result = await claimVendorAccount({ vendor, ownerId: state.ownerId, authStateId: state.id });
    if (!result.ok) {
      logEvent("warn", "linkedin.claim_conflict", { accountId, reason: result.reason });
      return "processed";
    }
    await writeAudit({
      actor: state.ownerId,
      action: "linkedin.account_connected",
      entity: "LinkedInAccount",
      entityId: result.account.id,
      meta: { eventType: event.type, source: "webhook" },
    });
    return "processed";
  }

  if (!accountId) return "ignored";

  if (event.type.startsWith("account.status.")) {
    const status = event.type.slice("account.status.".length);
    const product = typeof event.payload?.product === "string" ? event.payload.product : null;
    if (product) {
      await mergeProductStatus(accountId, product, status);
      return "processed";
    }
    await updateLocalStatus({ unipileAccountId: accountId, status });
    return "processed";
  }

  if (event.type === "account.locked") {
    await updateLocalStatus({ unipileAccountId: accountId, isLocked: true });
    return "processed";
  }

  if (event.type === "account.unlocked") {
    await updateLocalStatus({ unipileAccountId: accountId, isLocked: false });
    return "processed";
  }

  if (event.type === "account.remove") {
    await updateLocalStatus({ unipileAccountId: accountId, removed: true });
    return "processed";
  }

  // relation.new, follower.new, message.*, account.initial_sync.*: recorded,
  // nothing to do in Phase 1 because no LinkedIn action is automated.
  return "ignored";
}
