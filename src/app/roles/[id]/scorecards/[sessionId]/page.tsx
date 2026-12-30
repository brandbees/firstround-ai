import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/ui/panel";
import { prisma } from "@/lib/prisma";
import { englishCaption } from "@/lib/english-caption";
import { listedCallCost, listedScoreCost } from "@/lib/cost-display";
import { cvIdentityMismatch, cvNameMismatch, flagKind, sessionOutcomeLabel } from "@/lib/interview-complete";
import type { ScoreCategory, ScoreHighlights } from "@/lib/score";
import { AllowRetry } from "./allow-retry";
import { DeleteScorecard } from "./delete-scorecard";
import { ScorecardPanels } from "./scorecard-panels";

function asCategories(value: unknown): ScoreCategory[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name : "";
    if (!name) return [];
    return [
      {
        name,
        score: typeof row.score === "number" ? row.score : 0,
        weight: typeof row.weight === "number" ? row.weight : 0,
        note: typeof row.note === "string" ? row.note : "",
      },
    ];
  });
}

function asFlags(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asHighlights(value: unknown): ScoreHighlights {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const quotes = Array.isArray(row.quotes)
    ? row.quotes.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const quote = item as Record<string, unknown>;
        if (typeof quote.quote !== "string" || !englishCaption(quote.quote)) return [];
        return [{ quote: quote.quote, why: typeof quote.why === "string" ? quote.why : "" }];
      })
    : [];
  return {
    summary: typeof row.summary === "string" ? row.summary : "",
    quotes,
    callCostUsd: typeof row.callCostUsd === "number" ? row.callCostUsd : 0,
    scoringCostUsd: typeof row.scoringCostUsd === "number" ? row.scoringCostUsd : 0,
    scoringUsage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0 },
    askedQuestions: Array.isArray(row.askedQuestions)
      ? row.askedQuestions.filter((item): item is string => typeof item === "string")
      : [],
    skippedQuestions: Array.isArray(row.skippedQuestions)
      ? row.skippedQuestions.filter((item): item is string => typeof item === "string")
      : [],
    askedCount: typeof row.askedCount === "number" ? row.askedCount : undefined,
    plannedCount: typeof row.plannedCount === "number" ? row.plannedCount : undefined,
  };
}

function asLines(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { role?: unknown; text?: unknown; at?: unknown };
    const text = englishCaption(typeof row.text === "string" ? row.text : "");
    if (!text) return [];
    return [
      {
        role: row.role === "candidate" ? "Candidate" : "Interviewer",
        text,
        at: typeof row.at === "number" && Number.isFinite(row.at) ? row.at : undefined,
      },
    ];
  });
}

function money(value: number) {
  return `$${value.toFixed(6)}`;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ScorecardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; sessionId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  const { id, sessionId } = await params;
  const raw = await searchParams;
  const tab = firstParam(raw.tab);
  const jump = firstParam(raw.jump);
  const role = await prisma.role.findUnique({ where: { id } });
  if (!role || !session?.user?.id || role.ownerId !== session.user.id) notFound();

  const interview = await prisma.interviewSession.findFirst({
    where: { id: sessionId, roleId: role.id },
    include: { candidate: true, score: true, cost: true },
  });
  if (!interview) notFound();

  const categories = asCategories(interview.score?.categoryScoresJson);
  const flags = asFlags(interview.score?.redFlagsJson);
  const callFlags = flags.filter((flag) => flagKind(flag) === "call");
  const candidateFlags = flags.filter((flag) => flagKind(flag) === "candidate");
  if (cvIdentityMismatch(interview.candidate.email, interview.candidate.parsedProfileJson)) {
    candidateFlags.push("PDF email does not match the invited email");
  }
  if (cvNameMismatch(interview.candidate.name, interview.candidate.parsedProfileJson)) {
    candidateFlags.push("PDF name does not match the candidate name");
  }
  const highlights = asHighlights(interview.score?.highlightsJson);
  const lines = asLines(interview.transcriptJson);
  const callCost = listedCallCost(interview.cost);
  const scoringKnown =
    interview.score != null &&
    interview.score.highlightsJson != null &&
    typeof (interview.score.highlightsJson as { scoringCostUsd?: unknown }).scoringCostUsd === "number";
  const scoringCost = scoringKnown ? highlights.scoringCostUsd : interview.score ? 0 : null;
  const totalCost = listedScoreCost({
    cost: interview.cost,
    score: interview.score,
    scoringCostUsd: scoringKnown ? highlights.scoringCostUsd : interview.score ? 0 : null,
  });
  const hasAudio = Boolean(interview.audioUrl);
  const outcome = sessionOutcomeLabel(interview);

  return (
    <AppShell email={session.user.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[16px] font-medium leading-6 text-accent">Scorecard</p>
            <h1 className="mt-2 text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">
              {interview.candidate.name}
            </h1>
            <p className="mt-3 text-[18px] leading-7">
              {role.title} · {outcome}
              {interview.durationSec != null ? ` · ${interview.durationSec}s` : ""}
            </p>
            {interview.candidate.cvFileUrl ? (
              <p className="mt-2 text-[16px] leading-6">
                <a
                  href={`/api/roles/${role.id}/cv/${interview.candidate.id}`}
                  className="underline decoration-border underline-offset-4 hover:text-accent"
                >
                  Open PDF
                </a>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/roles/${role.id}/scorecards`}
              className="inline-flex h-12 cursor-pointer items-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 hover:bg-bg"
            >
              Back to scorecards
            </Link>
            <AllowRetry sessionId={interview.id} name={interview.candidate.name} />
            <DeleteScorecard sessionId={interview.id} roleId={role.id} name={interview.candidate.name} />
          </div>
        </div>

        <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-8">
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">Result</h2>
              <p className="mt-4 text-[64px] font-semibold leading-none tabular-nums">
                {interview.score?.totalScore ?? "—"}
              </p>
              <p className="mt-3 text-[18px] leading-7 text-secondary">Out of 100</p>
              {highlights.summary ? (
                <p className="mt-6 text-[18px] leading-7">{highlights.summary}</p>
              ) : (
                <p className="mt-6 text-[18px] leading-7 text-secondary">Scoring has not finished for this call.</p>
              )}
              <p className="mt-4 text-[16px] leading-6 text-secondary">
                A person decides whether to continue. This score is a draft from the call.
              </p>
              {interview.score?.managerRank != null || interview.score?.managerNote ? (
                <div className="mt-6 border-t border-border pt-4">
                  <p className="text-[16px] font-medium leading-6">Hiring review</p>
                  {interview.score.managerRank != null ? (
                    <p className="mt-2 text-[16px] leading-6">Rank {interview.score.managerRank}</p>
                  ) : null}
                  {interview.score.managerNote ? (
                    <p className="mt-2 text-[16px] leading-6 text-secondary">{interview.score.managerNote}</p>
                  ) : null}
                </div>
              ) : null}
            </Panel>

            {highlights.plannedCount ? (
              <Panel className="p-6">
                <h2 className="text-[24px] font-semibold leading-8">Questions tested</h2>
                <p className="mt-3 text-[18px] leading-7">
                  Asked {highlights.askedCount ?? 0} of {highlights.plannedCount}
                </p>
                {highlights.skippedQuestions?.length ? (
                  <ul className="mt-4 flex flex-col gap-3">
                    {highlights.skippedQuestions.map((question) => (
                      <li key={question} className="text-[16px] leading-6 text-secondary">
                        Skipped · {question}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[16px] leading-6 text-secondary">Every saved question was asked.</p>
                )}
              </Panel>
            ) : null}

            <ScorecardPanels
              initialTab={tab}
              jump={jump}
              categories={categories}
              quotes={highlights.quotes}
              lines={lines}
            />
          </div>

          <aside className="flex flex-col gap-8 xl:sticky xl:top-8">
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">Recording</h2>
              {hasAudio ? (
                <>
                  <audio
                    className="mt-4 w-full"
                    controls
                    preload="metadata"
                    src={`/api/interviews/${interview.id}/audio`}
                  >
                    Your browser cannot play this recording.
                  </audio>
                  {interview.durationSec != null ? (
                    <p className="mt-2 text-[16px] leading-6 text-secondary">
                      Call length {interview.durationSec}s
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="mt-4 text-[18px] leading-7 text-secondary">
                  No recording saved. Allow a retry if the candidate should try again.
                </p>
              )}
            </Panel>
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">Call issues</h2>
              {callFlags.length === 0 ? (
                <p className="mt-4 text-[18px] leading-7 text-secondary">None recorded.</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-3">
                  {callFlags.map((flag) => (
                    <li key={flag} className="text-[18px] leading-7">
                      {flag}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">Candidate flags</h2>
              {candidateFlags.length === 0 ? (
                <p className="mt-4 text-[18px] leading-7 text-secondary">None recorded.</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-3">
                  {candidateFlags.map((flag) => (
                    <li key={flag} className="text-[18px] leading-7">
                      {flag}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">API cost</h2>
              <p className="mt-4 text-[18px] leading-7">
                Call {callCost == null ? "unknown" : money(callCost)}
              </p>
              <p className="mt-2 text-[18px] leading-7">
                Scoring {scoringCost == null ? "unknown" : money(scoringCost)}
              </p>
              <p className="mt-4 text-[24px] font-semibold tabular-nums leading-8">
                {totalCost == null ? "Unknown" : money(totalCost)}
              </p>
              <p className="mt-2 text-[16px] leading-6 text-secondary">
                JD, PDF, and pay estimate costs are not in this total.
              </p>
            </Panel>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
