import { englishCaption } from "@/lib/english-caption";
import { sessionIsRankable, sessionOutcomeLabel } from "@/lib/interview-complete";
import { prisma } from "@/lib/prisma";

export type ShortlistRow = {
  sessionId: string;
  name: string;
  email: string;
  linkedinUrl: string | null;
  status: string;
  durationSec: number | null;
  endedAt: string | null;
  totalScore: number | null;
  redFlags: string[];
  summary: string;
  quote: string;
  hasAudio: boolean;
  highlightStartSec: number;
  highlightEndSec: number;
  outcome: string;
};

export type ShortlistPayload = {
  ranked: ShortlistRow[];
  review: ShortlistRow[];
};

type TranscriptLine = { role?: string; text?: string; at?: number };

function asFlags(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function asSummary(value: unknown) {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return typeof row.summary === "string" ? row.summary : "";
}

function asQuote(value: unknown) {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  if (!Array.isArray(row.quotes)) return "";
  for (const item of row.quotes) {
    if (!item || typeof item !== "object") continue;
    const quote = (item as Record<string, unknown>).quote;
    if (typeof quote === "string" && englishCaption(quote)) return quote;
  }
  return "";
}

function asTranscript(value: unknown): TranscriptLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const text = englishCaption(typeof row.text === "string" ? row.text : "");
    if (!text) return [];
    const at = typeof row.at === "number" && Number.isFinite(row.at) ? Math.max(0, row.at) : undefined;
    return [{ role: typeof row.role === "string" ? row.role : "", text, at }];
  });
}

function quoteMatch(line: string, quote: string) {
  const needle = quote.trim().toLowerCase();
  if (!needle) return false;
  const hay = line.toLowerCase();
  return hay.includes(needle) || needle.includes(hay);
}

export function highlightWindow(lines: TranscriptLine[], quote: string, durationSec: number | null) {
  const duration = durationSec && durationSec > 0 ? durationSec : 0;
  const fallbackEnd = duration > 0 ? Math.min(duration, 12) : 12;
  if (!quote || lines.length === 0) {
    return { start: 0, end: fallbackEnd };
  }

  let index = lines.findIndex((line) => quoteMatch(String(line.text ?? ""), quote));
  if (index < 0) index = Math.max(0, lines.findIndex((line) => line.role === "candidate"));
  const line = lines[index] ?? lines[0];
  const next = lines[index + 1];

  if (typeof line.at === "number") {
    const start = Math.max(0, line.at);
    const nextAt = typeof next?.at === "number" ? next.at : start + 16;
    const endCap = duration > 0 ? duration : nextAt;
    return { start, end: Math.min(endCap, Math.max(start + 4, nextAt)) };
  }

  if (duration <= 0) return { start: 0, end: fallbackEnd };
  const start = Math.max(0, (index / lines.length) * duration - 0.4);
  const rawEnd = ((index + 1) / lines.length) * duration;
  return { start, end: Math.min(duration, Math.max(start + 6, rawEnd)) };
}

function toRow(row: {
  id: string;
  status: string;
  durationSec: number | null;
  endedAt: Date | null;
  audioUrl: string | null;
  transcriptJson: unknown;
  candidate: { name: string; email: string; linkedinUrl: string | null };
  score: { totalScore: number | null; redFlagsJson: unknown; highlightsJson: unknown } | null;
}): ShortlistRow {
  const quote = asQuote(row.score?.highlightsJson);
  const window = highlightWindow(asTranscript(row.transcriptJson), quote, row.durationSec);
  return {
    sessionId: row.id,
    name: row.candidate.name,
    email: row.candidate.email,
    linkedinUrl: row.candidate.linkedinUrl,
    status: row.status,
    durationSec: row.durationSec,
    endedAt: row.endedAt?.toISOString() ?? null,
    totalScore: row.score?.totalScore ?? null,
    redFlags: asFlags(row.score?.redFlagsJson),
    summary: asSummary(row.score?.highlightsJson),
    quote,
    hasAudio: Boolean(row.audioUrl),
    highlightStartSec: window.start,
    highlightEndSec: window.end,
    outcome: sessionOutcomeLabel(row),
  };
}

export async function loadShortlist(roleId: string): Promise<ShortlistRow[]> {
  const payload = await loadShortlistBoard(roleId);
  return payload.ranked;
}

export async function loadShortlistBoard(roleId: string): Promise<ShortlistPayload> {
  const sessions = await prisma.interviewSession.findMany({
    where: { roleId, status: { in: ["completed", "expired", "aborted"] } },
    include: { candidate: true, score: true },
    orderBy: { endedAt: "desc" },
  });

  const ranked: ShortlistRow[] = [];
  const review: ShortlistRow[] = [];
  for (const row of sessions) {
    const mapped = toRow(row);
    if (sessionIsRankable(row)) ranked.push(mapped);
    else review.push(mapped);
  }
  return { ranked, review };
}

export function csvCell(value: string | number | null | undefined) {
  const text = value == null ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
