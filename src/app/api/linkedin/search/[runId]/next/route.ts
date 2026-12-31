import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { moduleGate } from "@/lib/linkedin/guards";
import { pauseAccountIfVendorFailed } from "@/lib/linkedin/health";
import { serializeRun } from "@/lib/linkedin/sourcing";
import { storeSearchPage } from "@/lib/linkedin/store";
import { countToday, dailySearchCap, recordOperation } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { linkedinSearchEnabled } from "@/lib/unipile/config";
import { toHttpError } from "@/lib/unipile/errors";
import { searchPeoplePage } from "@/lib/unipile/search";

export async function POST(_request: Request, ctx: { params: Promise<{ runId: string }> }) {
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

  const { runId } = await ctx.params;
  const run = await prisma.linkedInSearchRun.findUnique({ where: { id: runId } });
  if (!run) {
    return NextResponse.json({ error: "Search run not found" }, { status: 404 });
  }

  const role = await prisma.role.findUnique({ where: { id: run.roleId } });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Search run not found" }, { status: 404 });
  }
  if (!run.cursor) {
    return NextResponse.json({ error: "No more results for this search" }, { status: 400 });
  }

  const account = await prisma.linkedInAccount.findUnique({ where: { id: run.accountId } });
  if (!account || account.ownerId !== session.user.id || !account.unipileAccountId) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }
  if (account.isLocked || account.status !== "running" || account.pausedAt) {
    return NextResponse.json(
      { error: "This LinkedIn account cannot search right now" },
      { status: 409 },
    );
  }

  if ((await countToday(account.id, "search")) >= dailySearchCap()) {
    return NextResponse.json(
      { error: `Daily search limit reached (${dailySearchCap()}/day). It resets tomorrow.` },
      { status: 429 },
    );
  }

  const distances = Array.isArray(run.networkDistanceJson)
    ? (run.networkDistanceJson as unknown[]).filter((value): value is number => typeof value === "number")
    : undefined;

  try {
    const page = await searchPeoplePage({
      accountId: account.unipileAccountId,
      body: { keywords: run.keywords, ...(distances?.length ? { network_distance: distances } : {}) },
      cursor: run.cursor,
    });
    await recordOperation(account.id, "search");
    const candidates = await storeSearchPage({
      roleId: run.roleId,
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

    return NextResponse.json({ run: serializeRun(updated), candidates });
  } catch (error) {
    const mapped = toHttpError(error);
    logEvent("warn", "linkedin.search_next_failed", { runId: run.id, code: mapped.body.code });
    await pauseAccountIfVendorFailed(account.id, error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
