import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { stampInterviewAudioDuration } from "@/lib/audio-duration";
import { hangupOpenAiCall } from "@/lib/realtime-hangup";
import { interviewWasLive, scoreInterview } from "@/lib/score";

export async function settleInterruptedInterview(candidateId: string) {
  const open = await prisma.interviewSession.findFirst({
    where: { candidateId, status: "in_progress" },
    include: { events: { select: { type: true } } },
  });
  if (!open) return null;

  await hangupOpenAiCall(open.openaiCallId);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const latest = await prisma.interviewSession.findUnique({
    where: { id: open.id },
    include: { events: { select: { type: true } } },
  });
  if (latest?.audioUrl) {
    const durationGuess = latest.startedAt
      ? Math.max(0, Math.round((Date.now() - latest.startedAt.getTime()) / 1000))
      : 0;
    await stampInterviewAudioDuration(latest.audioUrl, durationGuess).catch(() => undefined);
  }
  const live =
    Boolean(latest?.events.some((event) => event.type === "clock_start")) ||
    interviewWasLive(latest?.transcriptJson ?? open.transcriptJson);
  const startedAt = latest?.startedAt ?? open.startedAt;
  const durationSec = startedAt ? Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000)) : 0;

  await prisma.interviewSession.update({
    where: { id: open.id },
    data: {
      status: live ? "completed" : "aborted",
      endedAt: new Date(),
      durationSec,
    },
  });
  await prisma.interviewEvent.create({
    data: {
      sessionId: open.id,
      type: "refresh_settle",
      payloadJson: { live, durationSec },
    },
  });

  if (live) {
    after(() => {
      void scoreInterview(open.id).catch(() => undefined);
    });
  }

  return live ? "completed" : "aborted";
}
