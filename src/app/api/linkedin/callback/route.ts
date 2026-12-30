import { NextResponse } from "next/server";
import { appUrl } from "@/lib/app-url";
import { writeAudit } from "@/lib/audit";
import { recordOperation } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { claimVendorAccount, getVendorAccount } from "@/lib/unipile/accounts";
import { consumeAuthState } from "@/lib/unipile/auth";
import type { VendorAccount } from "@/lib/unipile/types";

function redirectWith(params: Record<string, string>) {
  const target = appUrl("/settings/linkedin");
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  return NextResponse.redirect(target);
}

/**
 * Hosted Auth redirect target. Public route: authenticity comes from the
 * single-use nonce, not from a session cookie.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id");
  const state = url.searchParams.get("state");
  const errorTitle = url.searchParams.get("error_title");

  if (errorTitle) {
    return redirectWith({ linkedin: "failed", reason: errorTitle.slice(0, 120) });
  }
  if (!accountId || !state) {
    return redirectWith({ linkedin: "failed", reason: "missing_parameters" });
  }

  try {
    const consumed = await consumeAuthState({ nonce: state, source: "callback" });
    if (!consumed) {
      return redirectWith({ linkedin: "failed", reason: "link_expired" });
    }

    let vendor: VendorAccount;
    try {
      vendor = await getVendorAccount(accountId);
    } catch (error) {
      logEvent("warn", "linkedin.callback_account_fetch_failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
      vendor = { id: accountId, name: null, status: null, isLocked: false, products: null, memberId: null };
    }

    const result = await claimVendorAccount({
      vendor,
      ownerId: consumed.ownerId,
      authStateId: consumed.id,
    });
    if (!result.ok) {
      return redirectWith({
        linkedin: result.reason === "conflict" ? "conflict" : "failed",
        reason: result.reason,
      });
    }

    await recordOperation(result.account.id, "account");
    await writeAudit({
      actor: consumed.ownerId,
      action: "linkedin.account_connected",
      entity: "LinkedInAccount",
      entityId: result.account.id,
      meta: { source: "callback", unipileAccountId: accountId },
    });

    return redirectWith({ linkedin: "connected" });
  } catch (error) {
    logEvent("error", "linkedin.callback_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return redirectWith({ linkedin: "failed", reason: "unexpected_error" });
  }
}
