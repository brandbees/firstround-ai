import { NextResponse } from "next/server";
import { canAccessInterview } from "@/lib/interview-access";
import { prisma } from "@/lib/prisma";
import { interviewCapSeconds } from "@/lib/cap";
import { costUsd, emptyUsage, type UsageTotals } from "@/lib/cost";
import { englishTranscript } from "@/lib/english-caption";
import { hangupOpenAiCall } from "@/lib/realtime-hangup";
import { candidateSpoke, scoreInterview } from "@/lib/score";

const MODEL = "gpt-realtime-2.1-mini";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    sessionId?: string;
    transcript?: unknown;
    usage?: UsageTotals;
    endedReason?: "user" | "cap" | "error";
    measure?: {
      connectMs?: number;
      device?: string;
      userAgent?: string;
      viewport?: string;
    };
  };

  if (!body.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const access = await canAccessInterview(body.sessionId);
  if (!access.allowed || !access.interview?.startedAt) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }
  const interview = access.interview;
  const startedAt = interview.startedAt;
  if (!startedAt) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  await hangupOpenAiCall(interview.openaiCallId);

  const alreadyDone =
    interview.status === "completed" || interview.status === "expired" || interview.status === "aborted";
  const endedAt = interview.endedAt ?? new Date();
  const capSeconds = interviewCapSeconds();
  const durationSec = Math.max(
    0,
    Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
  );
  const overCap = durationSec > capSeconds + 5;
  const usage = body.usage ?? emptyUsage();
  const usd = costUsd(MODEL, usage);
  const storedDuration = Math.min(durationSec, capSeconds);
  const transcript = englishTranscript(
    Array.isArray(body.transcript) ? (body.transcript as { role?: string; text?: string }[]) : [],
  );
  const spoke = candidateSpoke(transcript);
  const status = alreadyDone
    ? interview.status
    : body.endedReason === "error" || !spoke
      ? "aborted"
      : overCap || body.endedReason === "cap"
        ? "expired"
        : "completed";

  if (!alreadyDone) {
    await prisma.interviewSession.update({
      where: { id: interview.id },
      data: {
        status,
        endedAt,
        durationSec: storedDuration,
        transcriptJson: transcript,
      },
    });
  } else if (transcript.length) {
    const current = Array.isArray(interview.transcriptJson) ? interview.transcriptJson : [];
    if (transcript.length >= current.length) {
      await prisma.interviewSession.update({
        where: { id: interview.id },
        data: { transcriptJson: transcript },
      });
    }
  }

  await prisma.interviewCost.upsert({
    where: { interviewSessionId: interview.id },
    update: {
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: storedDuration,
      costUsd: usd,
      rawUsageJson: usage,
    },
    create: {
      interviewSessionId: interview.id,
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: storedDuration,
      costUsd: usd,
      rawUsageJson: usage,
    },
  });

  if (!alreadyDone) {
    await prisma.interviewEvent.create({
      data: {
        sessionId: interview.id,
        type: status === "aborted" ? "abort" : overCap ? "cap" : "complete",
        payloadJson: { durationSec, costUsd: usd, endedReason: body.endedReason ?? "user" },
      },
    });
  }

  if (body.measure && !alreadyDone) {
    const connectMs =
      typeof body.measure.connectMs === "number" && Number.isFinite(body.measure.connectMs)
        ? Math.max(0, Math.round(body.measure.connectMs))
        : null;
    await prisma.interviewEvent.create({
      data: {
        sessionId: interview.id,
        type: "measure",
        payloadJson: {
          connectMs,
          device: String(body.measure.device ?? "unknown").slice(0, 32),
          userAgent: String(body.measure.userAgent ?? "").slice(0, 240),
          viewport: String(body.measure.viewport ?? "").slice(0, 32),
        },
      },
    });
  }

  let score: { totalScore: number; apiCostUsd: number; scoringCostUsd: number } | null = null;
  if (status === "completed" || status === "expired") {
    try {
      const scored = await scoreInterview(interview.id);
      score = {
        totalScore: scored.totalScore,
        apiCostUsd: scored.apiCostUsd,
        scoringCostUsd: scored.scoringCostUsd,
      };
    } catch {
      score = null;
    }
  }

  const saved = await prisma.interviewScore.findUnique({
    where: { sessionId: interview.id },
    select: { apiCostUsd: true, totalScore: true },
  });

  return NextResponse.json({
    ok: true,
    durationSec: storedDuration,
    costUsd: usd,
    totalCostUsd: saved?.apiCostUsd != null ? Number(saved.apiCostUsd) : usd,
    status,
    scored: Boolean(score?.totalScore != null || saved?.totalScore != null),
  });
}
