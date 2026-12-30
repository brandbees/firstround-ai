import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { loadOwnedAccount, moduleGate, toClientAccount } from "@/lib/linkedin/guards";
import { prisma } from "@/lib/prisma";

const pauseSchema = z.object({
  paused: z.boolean(),
  reason: z.string().trim().max(200).optional(),
});

export async function POST(request: Request, ctx: { params: Promise<{ accountId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate({ requireApi: false });
  if (gate) return gate;

  const { accountId } = await ctx.params;
  const account = await loadOwnedAccount(accountId, session.user.id);
  if (!account) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }

  const parsed = pauseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid pause request" }, { status: 400 });
  }

  const updated = await prisma.linkedInAccount.update({
    where: { id: account.id },
    data: parsed.data.paused
      ? { pausedAt: new Date(), pauseReason: parsed.data.reason ?? "recruiter" }
      : { pausedAt: null, pauseReason: null },
  });

  await writeAudit({
    actor: session.user.id,
    action: parsed.data.paused ? "linkedin.account_paused" : "linkedin.account_resumed",
    entity: "LinkedInAccount",
    entityId: account.id,
    meta: parsed.data.reason ? { reason: parsed.data.reason } : undefined,
  });

  return NextResponse.json({ account: toClientAccount(updated) });
}
