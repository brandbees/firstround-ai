import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { loadOwnedAccount, moduleGate, toClientAccount } from "@/lib/linkedin/guards";
import { recordOperation } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { applyVendorSnapshot, getVendorAccount } from "@/lib/unipile/accounts";
import { toHttpError } from "@/lib/unipile/errors";

export async function POST(_request: Request, ctx: { params: Promise<{ accountId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate();
  if (gate) return gate;

  const { accountId } = await ctx.params;
  const account = await loadOwnedAccount(accountId, session.user.id);
  if (!account) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }
  if (!account.unipileAccountId) {
    return NextResponse.json({ error: "This account is not linked to Unipile" }, { status: 409 });
  }

  try {
    const vendor = await getVendorAccount(account.unipileAccountId);
    const updated = await applyVendorSnapshot(account.id, vendor);
    await recordOperation(account.id, "account");
    await writeAudit({
      actor: session.user.id,
      action: "linkedin.account_synced",
      entity: "LinkedInAccount",
      entityId: account.id,
      meta: { status: updated.status },
    });
    return NextResponse.json({ account: toClientAccount(updated) });
  } catch (error) {
    logEvent("warn", "linkedin.account_sync_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    const mapped = toHttpError(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
