import { after } from "next/server";
import { costUsd, type UsageTotals } from "@/lib/cost";
import { usageHasSpend } from "@/lib/cost-display";
import { englishTranscript } from "@/lib/english-caption";
import { prisma } from "@/lib/prisma";
import { candidateSpoke, scoreInterview } from "@/lib/score";

const MODEL = "gpt-realtime-2.1-mini";

export function asTranscriptLines(value: unknown) {
  return englishTranscript(
    Array.isArray(value) ? (value as { role?: string; text?: string; at?: number }[]) : [],
  );
}

export async function saveInterviewTranscript(sessionId: string, transcript: unknown) {
  const lines = asTranscriptLines(transcript);
  if (!lines.length) return lines;

  const currentRow = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    select: { transcriptJson: true },
  });
  const current = Array.isArray(currentRow?.transcriptJson) ? currentRow.transcriptJson : [];
  if (lines.length >= current.length) {
    await prisma.interviewSession.update({
      where: { id: sessionId },
      data: { transcriptJson: lines },
    });
  }
  return lines;
}

export async function saveInterviewUsage(
  sessionId: string,
  usage: UsageTotals | undefined,
  durationSec: number,
) {
  if (!usage || !usageHasSpend(usage)) return;
  const usd = costUsd(MODEL, usage);
  await prisma.interviewCost.upsert({
    where: { interviewSessionId: sessionId },
    update: {
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: durationSec,
      costUsd: usd,
      rawUsageJson: usage,
    },
    create: {
      interviewSessionId: sessionId,
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: durationSec,
      costUsd: usd,
      rawUsageJson: usage,
    },
  });
}

function emptySpeechScore(score: { redFlagsJson: unknown } | null) {
  if (!score) return true;
  const flags = Array.isArray(score.redFlagsJson) ? score.redFlagsJson.map(String) : [];
  return flags.includes("No candidate speech");
}

export async function rescoreIfSpeechArrived(sessionId: string) {
  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { score: true },
  });
  if (!session) return;
  if (session.status !== "completed" && session.status !== "expired") return;
  if (!candidateSpoke(session.transcriptJson)) return;
  if (!emptySpeechScore(session.score)) return;
  after(() => {
    void scoreInterview(sessionId).catch(() => undefined);
  });
}
