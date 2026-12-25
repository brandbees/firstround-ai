import { interviewCapSeconds } from "@/lib/cap";
import { emptyUsage } from "@/lib/cost";
import { prisma } from "@/lib/prisma";
import { hangupOpenAiCall } from "@/lib/realtime-hangup";
import { candidateSpoke, scoreInterview } from "@/lib/score";

export function armInterviewCap(sessionId: string, openaiCallId: string | null) {
  const capMs = interviewCapSeconds() * 1000;
  setTimeout(() => {
    void hangupOpenAiCall(openaiCallId);
    setTimeout(() => {
      void expireInterviewIfLive(sessionId);
    }, 8000);
  }, capMs);
}

export async function expireInterviewIfLive(sessionId: string) {
  const interview = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { cost: true },
  });
  if (!interview || interview.status !== "in_progress" || !interview.startedAt) return;

  const capSeconds = interviewCapSeconds();
  const durationSec = Math.max(0, Math.round((Date.now() - interview.startedAt.getTime()) / 1000));
  if (durationSec < capSeconds) return;

  await hangupOpenAiCall(interview.openaiCallId);
  const spoke = candidateSpoke(interview.transcriptJson);
  await prisma.interviewSession.update({
    where: { id: sessionId },
    data: {
      status: spoke ? "expired" : "aborted",
      endedAt: new Date(),
      durationSec: Math.min(durationSec, capSeconds),
    },
  });

  if (!interview.cost) {
    await prisma.interviewCost.create({
      data: {
        interviewSessionId: sessionId,
        model: "gpt-realtime-2.1-mini",
        audioSeconds: Math.min(durationSec, capSeconds),
        costUsd: 0,
        rawUsageJson: emptyUsage(),
      },
    });
  }

  await prisma.interviewEvent.create({
    data: {
      sessionId,
      type: "server_cap",
      payloadJson: { durationSec, capSeconds },
    },
  });

  if (spoke) {
    try {
      await scoreInterview(sessionId);
    } catch {
      // Cost row already exists; scoring failure is logged in scoreInterview.
    }
  }
}
