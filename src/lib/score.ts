import { chatCostUsd } from "@/lib/cost";
import { listedCallCost } from "@/lib/cost-display";
import { isPayFlag } from "@/lib/pay-check";
import { englishCaption } from "@/lib/english-caption";
import { completeJsonWithUsage } from "@/lib/openai-json";
import { prisma } from "@/lib/prisma";
import {
  asStringList,
  interviewScriptFrom,
  rubricCategoriesFrom,
} from "@/lib/role-view";
import { questionCoverage } from "@/lib/question-coverage";

type TranscriptLine = { role?: string; text?: string };

export type ScoreQuote = { quote: string; why: string };
export type ScoreCategory = { name: string; score: number; weight: number; note: string };
export type ScoreHighlights = {
  summary: string;
  quotes: ScoreQuote[];
  callCostUsd: number;
  scoringCostUsd: number;
  scoringUsage: { inputTokens: number; outputTokens: number; cachedTokens: number };
  askedQuestions?: string[];
  skippedQuestions?: string[];
  askedCount?: number;
  plannedCount?: number;
};

type ModelScore = {
  totalScore: number;
  summary: string;
  categoryScores: ScoreCategory[];
  redFlags: string[];
  highlights: ScoreQuote[];
};

const SCORE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["totalScore", "summary", "categoryScores", "redFlags", "highlights"],
  properties: {
    totalScore: { type: "integer", minimum: 0, maximum: 100 },
    summary: { type: "string" },
    categoryScores: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "score", "weight", "note"],
        properties: {
          name: { type: "string" },
          score: { type: "integer", minimum: 0, maximum: 100 },
          weight: { type: "integer", minimum: 0, maximum: 100 },
          note: { type: "string" },
        },
      },
    },
    redFlags: { type: "array", items: { type: "string" } },
    highlights: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["quote", "why"],
        properties: {
          quote: { type: "string" },
          why: { type: "string" },
        },
      },
    },
  },
};

function asLines(value: unknown): TranscriptLine[] {
  return Array.isArray(value) ? (value as TranscriptLine[]) : [];
}

function transcriptText(lines: TranscriptLine[]) {
  return lines
    .map((line) => `${line.role === "candidate" ? "Candidate" : "Interviewer"}: ${englishCaption(String(line.text ?? ""))}`)
    .filter((line) => line.length > 14)
    .join("\n");
}

export function candidateSpoke(transcript: unknown) {
  return Boolean(candidateText(asLines(transcript)));
}

export function interviewerSpoke(transcript: unknown) {
  return asLines(transcript).some(
    (line) => line.role === "interviewer" && Boolean(englishCaption(String(line.text ?? ""))),
  );
}

export function interviewWasLive(transcript: unknown) {
  return candidateSpoke(transcript) || interviewerSpoke(transcript);
}

function candidateText(lines: TranscriptLine[]) {
  return lines
    .filter((line) => line.role === "candidate")
    .map((line) => englishCaption(String(line.text ?? "")))
    .filter(Boolean)
    .join("\n");
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function quoteIsReal(quote: string, spoken: string) {
  const needle = normalize(quote);
  if (needle.length < 12) return false;
  return normalize(spoken).includes(needle);
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function weightedTotal(categories: ScoreCategory[]) {
  const weightSum = categories.reduce((sum, row) => sum + Math.max(row.weight, 0), 0);
  if (!weightSum) return 0;
  const total = categories.reduce((sum, row) => sum + clampScore(row.score) * Math.max(row.weight, 0), 0);
  return clampScore(total / weightSum);
}

function cvText(parsed: unknown) {
  if (!parsed || typeof parsed !== "object") return "";
  const text = (parsed as { text?: unknown }).text;
  return typeof text === "string" ? text.slice(0, 8000) : "";
}

function dealbreakerCap(total: number, flags: string[], spoken: string) {
  const blob = `${flags.join(" ")} ${spoken}`.toLowerCase();
  const locationMiss =
    /(hybrid|lahore|onsite|on-site|work mode|location)/.test(blob) &&
    /(only work fully remote|remote only|does not work|unwilling|refus|cannot work|can't work|not able)/.test(blob);
  if (locationMiss) return Math.min(total, 39);
  return total;
}

function fallbackQuote(spoken: string): ScoreQuote[] {
  const line = spoken
    .split("\n")
    .map((item) => item.trim())
    .sort((a, b) => b.length - a.length)[0];
  if (!line) return [];
  return [{ quote: line.slice(0, 220), why: "Longest candidate line from this call." }];
}

export async function scoreInterview(sessionId: string) {
  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: {
      candidate: true,
      cost: true,
      role: { include: { idealProfile: true } },
    },
  });
  if (!session) throw new Error("Interview session not found");

  const callCostUsd = listedCallCost(session.cost);
  const lines = asLines(session.transcriptJson);
  const spoken = candidateText(lines);
  const rubric = rubricCategoriesFrom(session.role.idealProfile?.rubricJson);
  const script = interviewScriptFrom(session.role.idealProfile?.interviewScriptJson);
  const coverage = questionCoverage(
    script.items.map((item) => item.prompt),
    session.transcriptJson,
  );

  if (!spoken) {
    const highlights: ScoreHighlights = {
      summary: "No candidate speech was saved for this call.",
      quotes: [],
      callCostUsd: callCostUsd ?? 0,
      scoringCostUsd: 0,
      scoringUsage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0 },
      askedQuestions: coverage.asked,
      skippedQuestions: coverage.skipped,
      askedCount: coverage.askedCount,
      plannedCount: coverage.plannedCount,
    };
    await prisma.interviewScore.upsert({
      where: { sessionId },
      update: {
        totalScore: 0,
        categoryScoresJson: [],
        redFlagsJson: ["No candidate speech"],
        highlightsJson: highlights,
        apiCostUsd: callCostUsd,
      },
      create: {
        sessionId,
        totalScore: 0,
        categoryScoresJson: [],
        redFlagsJson: ["No candidate speech"],
        highlightsJson: highlights,
        apiCostUsd: callCostUsd,
      },
    });
    return { totalScore: 0, apiCostUsd: callCostUsd, scoringCostUsd: 0, callCostUsd };
  }

  try {
    const result = await completeJsonWithUsage<ModelScore>({
      name: "interview_score",
      schema: SCORE_SCHEMA,
      instructions: [
        "You score one first-round voice screen against this role's Ideal Candidate rubric.",
        "Use the transcript first. Use the CV only as supporting evidence.",
        "Return a 0-100 total. Score each rubric category 0-100. Weights come from the rubric.",
        "Every highlight quote must be copied exactly from the candidate's spoken words. Do not invent quotes.",
        "Red flags must be specific: missing must-haves, dealbreakers, empty answers, or location mismatch.",
        "Do not reward the interviewer's questions. Vague, generic, or 'I can do anything' answers score low.",
        "Specific examples, ownership, and a completed availability check score higher.",
        "Do not score, flag, or cap the total for pay, salary, compensation, benefits, perks, or a listed pay range. Those stay with the hiring team.",
        "If the candidate refuses the required location or work mode, add a red flag. That is a dealbreaker: totalScore must be 39 or lower even if the skill answers are decent.",
        "If the answers that were given are thin, say so and keep the score conservative. A call that ended early is not by itself a reason to lower the score.",
        "If the candidate never spoke, totalScore must be 0.",
        "Score the answers the candidate actually gave. If a saved question was rephrased, or answered during a follow-up, count that evidence.",
        "Do not penalize skipped questions, and do not add a red flag because a question was not asked.",
        "If the candidate answered most of the saved questions, score those answers. Do not cap the total only because the call ended before every question.",
        "A longer call can support deeper evidence. Judge the answers that were given.",
      ].join(" "),
      input: JSON.stringify({
        role: {
          title: session.role.title,
          location: session.role.location,
          workMode: session.role.workMode,
          mustHaves: asStringList(session.role.idealProfile?.mustHavesJson),
          redFlags: asStringList(session.role.idealProfile?.redFlagsJson),
          rubric,
          expectedAnswers: script.items.filter((item) => coverage.asked.includes(item.prompt)),
          skippedQuestions: coverage.skipped,
          availabilityCheck: "Ask notice period and weekly hours. Do not use pay, salary, perks, or a pay range.",
        },
        candidate: {
          name: session.candidate.name,
          cv: cvText(session.candidate.parsedProfileJson),
        },
        interview: {
          status: session.status,
          durationSec: session.durationSec,
          askedCount: coverage.askedCount,
          plannedCount: coverage.plannedCount,
          transcript: transcriptText(lines),
        },
      }),
    });

    const categoryScores = (result.data.categoryScores ?? []).map((row) => ({
      name: String(row.name ?? "").slice(0, 120),
      score: clampScore(row.score),
      weight: clampScore(row.weight),
      note: String(row.note ?? "").slice(0, 280),
    }));
    const quotes = (result.data.highlights ?? [])
      .map((row) => ({
        quote: String(row.quote ?? "").trim().slice(0, 280),
        why: String(row.why ?? "").trim().slice(0, 220),
      }))
      .filter((row) => englishCaption(row.quote) && quoteIsReal(row.quote, spoken))
      .slice(0, 5);
    const scoringCostUsd = chatCostUsd(result.usage);
    const apiCostUsd =
      callCostUsd == null ? null : Number((callCostUsd + scoringCostUsd).toFixed(6));
    const flags = (result.data.redFlags ?? [])
      .map((item) => String(item).slice(0, 220))
      .filter((item) => !isPayFlag(item))
      .slice(0, 8);
    const rawTotal = spoken ? weightedTotal(categoryScores) || clampScore(result.data.totalScore) : 0;
    const totalScore = dealbreakerCap(rawTotal, flags, spoken);
    const highlights: ScoreHighlights = {
      summary: String(result.data.summary ?? "").slice(0, 500),
      quotes: quotes.length ? quotes : fallbackQuote(spoken),
      callCostUsd: callCostUsd ?? 0,
      scoringCostUsd,
      scoringUsage: result.usage,
      askedQuestions: coverage.asked,
      skippedQuestions: coverage.skipped,
      askedCount: coverage.askedCount,
      plannedCount: coverage.plannedCount,
    };

    await prisma.interviewScore.upsert({
      where: { sessionId },
      update: {
        totalScore,
        categoryScoresJson: categoryScores,
        redFlagsJson: flags,
        highlightsJson: highlights,
        apiCostUsd,
      },
      create: {
        sessionId,
        totalScore,
        categoryScoresJson: categoryScores,
        redFlagsJson: flags,
        highlightsJson: highlights,
        apiCostUsd,
      },
    });
    await prisma.candidate.update({
      where: { id: session.candidateId },
      data: { fitScore: totalScore },
    });
    await prisma.interviewEvent.create({
      data: {
        sessionId,
        type: "scored",
        payloadJson: { totalScore, callCostUsd, scoringCostUsd, apiCostUsd },
      },
    });
    return { totalScore, apiCostUsd, scoringCostUsd, callCostUsd };
  } catch (error) {
    const apiCostUsd = callCostUsd;
    await prisma.interviewScore.upsert({
      where: { sessionId },
      update: { apiCostUsd },
      create: { sessionId, apiCostUsd },
    });
    await prisma.interviewEvent.create({
      data: {
        sessionId,
        type: "score_failed",
        payloadJson: { error: error instanceof Error ? error.message : "score failed", apiCostUsd },
      },
    });
    throw error;
  }
}
