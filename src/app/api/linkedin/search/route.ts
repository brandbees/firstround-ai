import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { moduleGate } from "@/lib/linkedin/guards";
import { pauseAccountIfVendorFailed } from "@/lib/linkedin/health";
import { buildPeopleSearchBody, serializeRun } from "@/lib/linkedin/sourcing";
import { storeSearchPage } from "@/lib/linkedin/store";
import { countToday, dailySearchCap, recordOperation } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { linkedinSearchEnabled } from "@/lib/unipile/config";
import { toHttpError } from "@/lib/unipile/errors";
import { searchPeoplePage } from "@/lib/unipile/search";

const bodySchema = z.object({
  roleId: z.string().min(1),
  accountId: z.string().min(1),
  keywords: z.string().trim().min(2).max(200),
  networkDistance: z.array(z.number().int().min(1).max(3)).max(3).optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate();
  if (gate) return gate;

  if (!linkedinSearchEnabled()) {
    return NextResponse.json(
      { error: "LinkedIn search is switched off on this environment" },
      { status: 403 },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a keyword and pick a role" }, { status: 400 });
  }
  const { roleId, accountId, keywords, networkDistance } = parsed.data;

  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const account = await prisma.linkedInAccount.findUnique({ where: { id: accountId } });
  if (!account || account.ownerId !== session.user.id) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }
  if (!account.unipileAccountId) {
    return NextResponse.json({ error: "This account is not linked to Unipile" }, { status: 409 });
  }
  if (account.isLocked) {
    return NextResponse.json({ error: "Unipile has locked this account" }, { status: 409 });
  }
  if (account.status !== "running") {
    return NextResponse.json({ error: "Reconnect this LinkedIn account first" }, { status: 409 });
  }
  if (account.pausedAt) {
    return NextResponse.json({ error: "This LinkedIn account is paused" }, { status: 409 });
  }

  const searchesToday = await countToday(account.id, "search");
  if (searchesToday >= dailySearchCap()) {
    return NextResponse.json(
      { error: `Daily search limit reached (${dailySearchCap()}/day). It resets tomorrow.` },
      { status: 429 },
    );
  }

  const searchBody = buildPeopleSearchBody({ keywords, networkDistance });
  const run = await prisma.linkedInSearchRun.create({
    data: {
      roleId: role.id,
      accountId: account.id,
      requestedById: session.user.id,
      keywords: searchBody.keywords,
      networkDistanceJson: searchBody.network_distance ?? undefined,
      status: "running",
    },
  });

  try {
    const page = await searchPeoplePage({ accountId: account.unipileAccountId, body: searchBody });
    await recordOperation(account.id, "search");
    const candidates = await storeSearchPage({
      roleId: role.id,
      accountId: account.id,
      runId: run.id,
      users: page.users,
    });
    const updated = await prisma.linkedInSearchRun.update({
      where: { id: run.id },
      data: {
        cursor: page.cursor,
        pagesFetched: { increment: 1 },
        resultCount: { increment: page.users.length },
        status: page.cursor ? "running" : "completed",
      },
    });
    await writeAudit({
      actor: session.user.id,
      action: "linkedin.search_run",
      entity: "LinkedInSearchRun",
      entityId: run.id,
      meta: { roleId: role.id, keywords: searchBody.keywords, results: page.users.length },
    });

    return NextResponse.json({ run: serializeRun(updated), candidates }, { status: 201 });
  } catch (error) {
    const mapped = toHttpError(error);
    await prisma.linkedInSearchRun
      .update({ where: { id: run.id }, data: { status: "failed", errorCode: mapped.body.code } })
      .catch(() => undefined);
    logEvent("warn", "linkedin.search_failed", {
      roleId: role.id,
      code: mapped.body.code,
    });
    await pauseAccountIfVendorFailed(account.id, error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
