import { after, NextResponse } from "next/server";
import { canAccessInterview } from "@/lib/interview-access";
import { prisma } from "@/lib/prisma";
import { sessionCallSeconds } from "@/lib/cap";
import { costUsd, emptyUsage, type UsageTotals } from "@/lib/cost";
import { usageHasSpend } from "@/lib/cost-display";
import { englishTranscript } from "@/lib/english-caption";
import { stampInterviewAudioDuration } from "@/lib/audio-duration";
import { hangupOpenAiCall } from "@/lib/realtime-hangup";
import { rescoreIfSpeechArrived, saveInterviewTranscript } from "@/lib/interview-progress";
import { interviewWasLive, scoreInterview } from "@/lib/score";

const MODEL = "gpt-realtime-2.1-mini";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    sessionId?: string;
    transcript?: unknown;
    usage?: UsageTotals;
    endedReason?: "user" | "cap" | "error" | "complete";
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

  const alreadyDone =
    interview.status === "completed" || interview.status === "expired" || interview.status === "aborted";
  const endedAt = interview.endedAt ?? new Date();
  const capSeconds = sessionCallSeconds(interview, interview.candidate.role.interviewMinutes);
  const durationSec = Math.max(
    0,
    Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
  );
  const overCap = durationSec > capSeconds + 5;
  const usage = body.usage ?? emptyUsage();
  const usd = usageHasSpend(usage) ? costUsd(MODEL, usage) : null;
  const storedDuration = Math.min(durationSec, capSeconds);
  const transcript = englishTranscript(
    Array.isArray(body.transcript) ? (body.transcript as { role?: string; text?: string }[]) : [],
  );
  const clockStarted = await prisma.interviewEvent.findFirst({
    where: { sessionId: interview.id, type: "clock_start" },
    select: { id: true },
  });
  const live = interviewWasLive(transcript) || Boolean(clockStarted);
  const status = alreadyDone
    ? interview.status
    : body.endedReason === "error" || !live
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
    await saveInterviewTranscript(interview.id, transcript);
    await rescoreIfSpeechArrived(interview.id);
  }

  after(() => {
    void hangupOpenAiCall(interview.openaiCallId);
  });

  if (usd != null) {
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
  }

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

  after(() => {
    void prisma.interviewSession
      .findUnique({
        where: { id: interview.id },
        select: { audioUrl: true, durationSec: true },
      })
      .then((audioRow) => {
        if (audioRow?.audioUrl) {
          return stampInterviewAudioDuration(audioRow.audioUrl, audioRow.durationSec);
        }
        return undefined;
      })
      .catch(() => undefined);
  });

  if ((status === "completed" || status === "expired") && !alreadyDone) {
    after(() => {
      void scoreInterview(interview.id).catch(() => undefined);
    });
  }

  return NextResponse.json({
    ok: true,
    durationSec: storedDuration,
    costUsd: usd ?? 0,
    totalCostUsd: usd,
    status,
    scored: false,
  });
}
