import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { appUrl } from "@/lib/app-url";
import { writeAudit } from "@/lib/audit";
import { moduleGate, toClientAccount } from "@/lib/linkedin/guards";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { createAuthState, createHostedAuthLink, discardAuthState } from "@/lib/unipile/auth";
import { toHttpError } from "@/lib/unipile/errors";

const createSchema = z.object({ consent: z.literal(true) });

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const accounts = await prisma.linkedInAccount.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ accounts: accounts.map(toClientAccount) });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate();
  if (gate) return gate;

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Explicit consent is required before connecting a LinkedIn account" },
      { status: 400 },
    );
  }

  const ownerId = session.user.id;
  let stateId: string | null = null;
  try {
    const { nonce, state, expiresAt } = await createAuthState({ ownerId, kind: "link" });
    stateId = state.id;
    const { link, expiresOn } = await createHostedAuthLink({
      nonce,
      redirectUri: appUrl("/api/linkedin/callback").toString(),
    });

    await writeAudit({
      actor: ownerId,
      action: "linkedin.consent",
      entity: "LinkedInAuthState",
      entityId: state.id,
    });
    await writeAudit({
      actor: ownerId,
      action: "linkedin.auth_link_created",
      entity: "LinkedInAuthState",
      entityId: state.id,
      meta: { kind: "link", expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json({ url: link, expiresOn }, { status: 201 });
  } catch (error) {
    if (stateId) await discardAuthState(stateId);
    logEvent("error", "linkedin.auth_link_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    const mapped = toHttpError(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
