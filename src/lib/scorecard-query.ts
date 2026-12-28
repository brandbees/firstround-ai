import { sessionOutcomeLabel } from "@/lib/interview-complete";
import { prisma } from "@/lib/prisma";

export const SCORECARD_PAGE_SIZE = 5;

export type ScorecardRow = {
  sessionId: string;
  name: string;
  email: string;
  status: string;
  durationSec: number | null;
  totalScore: number | null;
  costUsd: number | null;
  outcome: string;
};

export type ScorecardPayload = {
  rows: ScorecardRow[];
  page: number;
  pageCount: number;
  filteredCount: number;
  from: number;
  to: number;
  q: string;
  status: string;
  score: string;
};

function asStatus(value: string | null): "all" | "completed" | "expired" | "aborted" | "review" {
  return value === "completed" || value === "expired" || value === "aborted" || value === "review" ? value : "all";
}

function asScore(value: string | null): "all" | "high" | "mid" | "low" | "none" {
  return value === "high" || value === "mid" || value === "low" || value === "none" ? value : "all";
}

export async function loadScorecards(
  roleId: string,
  input: { q?: string | null; status?: string | null; score?: string | null; page?: string | null },
): Promise<ScorecardPayload> {
  const q = (input.q ?? "").trim().slice(0, 80);
  const status = asStatus(input.status ?? null);
  const score = asScore(input.score ?? null);
  const pageRaw = Number(input.page);
  const pageWanted = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;

  const where = {
    roleId,
    status:
      status === "all" || status === "review"
        ? { in: ["completed" as const, "expired" as const, "aborted" as const] }
        : status,
    ...(q
      ? {
          candidate: {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
            ],
          },
        }
      : {}),
    ...(score === "high"
      ? { score: { totalScore: { gte: 70 } } }
      : score === "mid"
        ? { score: { totalScore: { gte: 40, lt: 70 } } }
        : score === "low"
          ? { score: { totalScore: { lt: 40 } } }
          : score === "none"
            ? { OR: [{ score: null }, { score: { totalScore: null } }] }
            : {}),
  };

  const filteredCount = await prisma.interviewSession.count({ where });
  const pageCount = Math.max(1, Math.ceil(filteredCount / SCORECARD_PAGE_SIZE));
  const page = Math.min(pageWanted, pageCount);
  const sessions = await prisma.interviewSession.findMany({
    where,
    include: { candidate: true, score: true, cost: true },
    orderBy: { endedAt: "desc" },
    skip: (page - 1) * SCORECARD_PAGE_SIZE,
    take: SCORECARD_PAGE_SIZE,
  });

  const from = filteredCount === 0 ? 0 : (page - 1) * SCORECARD_PAGE_SIZE + 1;
  const to = Math.min(page * SCORECARD_PAGE_SIZE, filteredCount);

  return {
    rows: sessions.map((row) => ({
      sessionId: row.id,
      name: row.candidate.name,
      email: row.candidate.email,
      status: row.status,
      durationSec: row.durationSec,
      totalScore: row.score?.totalScore ?? null,
      costUsd:
        row.score?.apiCostUsd != null
          ? Number(row.score.apiCostUsd)
          : row.cost
            ? Number(row.cost.costUsd)
            : null,
      outcome: sessionOutcomeLabel(row),
    })),
    page,
    pageCount,
    filteredCount,
    from,
    to,
    q,
    status,
    score,
  };
}
