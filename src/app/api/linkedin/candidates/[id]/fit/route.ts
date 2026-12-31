import type { Prisma } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { scoreSourcedProfile } from "@/lib/linkedin/fit";
import { moduleGate } from "@/lib/linkedin/guards";
import { pauseAccountIfVendorFailed } from "@/lib/linkedin/health";
import { profileSummaryForFit } from "@/lib/linkedin/sourcing";
import { storeProfile } from "@/lib/linkedin/store";
import { countToday, dailyProfileCap, recordOperation } from "@/lib/linkedin/usage";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { asStringList } from "@/lib/role-view";
import { linkedinSearchEnabled } from "@/lib/unipile/config";
import { toHttpError } from "@/lib/unipile/errors";
import { getUserProfile } from "@/lib/unipile/profiles";

const PROFILE_TTL_MS = 24 * 60 * 60 * 1000;

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate();
  if (gate) return gate;

  if (!linkedinSearchEnabled()) {
    return NextResponse.json(
      { error: "LinkedIn sourcing is switched off on this environment" },
      { status: 403 },
    );
  }

  const { id } = await ctx.params;
  const candidate = await prisma.sourcedCandidate.findUnique({ where: { id } });
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  const role = await prisma.role.findUnique({
    where: { id: candidate.roleId },
    include: { idealProfile: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  const account = await prisma.linkedInAccount.findUnique({ where: { id: candidate.accountId } });
  if (!account || account.ownerId !== session.user.id || !account.unipileAccountId) {
    return NextResponse.json({ error: "LinkedIn account not found" }, { status: 404 });
  }
  if (account.isLocked || account.status !== "running" || account.pausedAt) {
    return NextResponse.json(
      { error: "This LinkedIn account cannot read profiles right now" },
      { status: 409 },
    );
  }

  try {
    const stale =
      !candidate.profileFetchedAt ||
      Date.now() - candidate.profileFetchedAt.getTime() > PROFILE_TTL_MS;
    let profile: unknown = candidate.profileJson;

    if (stale || !profile) {
      const used = await countToday(account.id, "profile");
      if (used >= dailyProfileCap()) {
        return NextResponse.json(
          {
            error: `Daily profile read limit reached (${dailyProfileCap()}/day). It resets tomorrow.`,
          },
          { status: 429 },
        );
      }
      profile = await getUserProfile({
        accountId: account.unipileAccountId,
        userId: candidate.providerUserId,
      });
      await recordOperation(account.id, "profile");
      await storeProfile(candidate.id, profile);
    }

    const { result, model } = await scoreSourcedProfile({
      roleTitle: role.title,
      location: role.location,
      workMode: role.workMode,
      mustHaves: asStringList(role.idealProfile?.mustHavesJson),
      redFlags: asStringList(role.idealProfile?.redFlagsJson),
      profileSummary: profileSummaryForFit(profile),
    });

    const evidenceJson = {
      summary: result.summary,
      evidence: result.evidence,
      redFlags: result.redFlags,
      model,
      scoredAt: new Date().toISOString(),
    } as Prisma.InputJsonValue;

    const updated = await prisma.sourcedCandidate.update({
      where: { id: candidate.id },
      data: { fitScore: result.totalScore, fitEvidenceJson: evidenceJson },
    });
    await writeAudit({
      actor: session.user.id,
      action: "linkedin.candidate_fit",
      entity: "SourcedCandidate",
      entityId: candidate.id,
      meta: { roleId: role.id, fitScore: result.totalScore },
    });

    return NextResponse.json({
      id: updated.id,
      fitScore: updated.fitScore,
      summary: result.summary,
      evidence: result.evidence,
      redFlags: result.redFlags,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("OPENAI_API_KEY")) {
      return NextResponse.json(
        { error: "Scoring is not configured on the server" },
        { status: 503 },
      );
    }
    logEvent("warn", "linkedin.candidate_fit_failed", {
      candidateId: candidate.id,
      message: error instanceof Error ? error.message : "unknown",
    });
    await pauseAccountIfVendorFailed(account.id, error);
    const mapped = toHttpError(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
