import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { loadOwnedAccount, moduleGate, toClientAccount } from "@/lib/linkedin/guards";
import { todayUsage } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { deleteVendorAccount } from "@/lib/unipile/accounts";
import { toHttpError, UnipileError } from "@/lib/unipile/errors";

type Context = { params: Promise<{ accountId: string }> };

export async function GET(_request: Request, ctx: Context) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { accountId } = await ctx.params;
  const account = await loadOwnedAccount(accountId, session.user.id);
  if (!account) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }

  return NextResponse.json({
    account: toClientAccount(account),
    usageToday: await todayUsage(account.id),
  });
}

export async function DELETE(_request: Request, ctx: Context) {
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

  try {
    if (account.unipileAccountId) {
      try {
        await deleteVendorAccount(account.unipileAccountId);
      } catch (error) {
        // Already gone at the vendor: the local cleanup should still succeed.
        if (!(error instanceof UnipileError && error.status === 404)) throw error;
      }
    }

    await prisma.linkedInAccount.update({
      where: { id: account.id },
      data: { status: "removed", disconnectedAt: new Date(), pausedAt: null, pauseReason: null },
    });
    await writeAudit({
      actor: session.user.id,
      action: "linkedin.account_disconnected",
      entity: "LinkedInAccount",
      entityId: account.id,
      meta: { unipileAccountId: account.unipileAccountId },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    logEvent("error", "linkedin.account_disconnect_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    const mapped = toHttpError(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
