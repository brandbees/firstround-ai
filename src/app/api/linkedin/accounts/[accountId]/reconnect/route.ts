import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { appUrl } from "@/lib/app-url";
import { writeAudit } from "@/lib/audit";
import { loadOwnedAccount, moduleGate } from "@/lib/linkedin/guards";
import { logEvent } from "@/lib/log";
import { createAuthState, createHostedAuthLink, discardAuthState } from "@/lib/unipile/auth";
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

  let stateId: string | null = null;
  try {
    const { nonce, state, expiresAt } = await createAuthState({
      ownerId: session.user.id,
      kind: "reconnect",
      targetAccountId: account.unipileAccountId,
    });
    stateId = state.id;
    const { link, expiresOn } = await createHostedAuthLink({
      nonce,
      redirectUri: appUrl("/api/linkedin/callback").toString(),
      reconnectAccountId: account.unipileAccountId,
    });

    await writeAudit({
      actor: session.user.id,
      action: "linkedin.auth_link_created",
      entity: "LinkedInAuthState",
      entityId: state.id,
      meta: { kind: "reconnect", expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json({ url: link, expiresOn }, { status: 201 });
  } catch (error) {
    if (stateId) await discardAuthState(stateId);
    logEvent("error", "linkedin.reconnect_link_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    const mapped = toHttpError(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
