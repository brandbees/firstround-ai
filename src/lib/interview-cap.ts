import { sessionCallSeconds } from "@/lib/cap";
import { prisma } from "@/lib/prisma";
import { hangupOpenAiCall } from "@/lib/realtime-hangup";
import { interviewWasLive, scoreInterview } from "@/lib/score";

export function armInterviewCap(sessionId: string, openaiCallId: string | null, capSeconds: number) {
  const capMs = Math.max(1, capSeconds) * 1000;
  setTimeout(() => {
    void finishIfPastCap(sessionId, openaiCallId);
  }, capMs);
}

async function finishIfPastCap(sessionId: string, openaiCallId: string | null) {
  const interview = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { role: { select: { interviewMinutes: true } } },
  });
  if (!interview || interview.status !== "in_progress" || !interview.startedAt) return;

  const capSeconds = sessionCallSeconds(interview, interview.role.interviewMinutes);
  const durationSec = Math.max(0, Math.round((Date.now() - interview.startedAt.getTime()) / 1000));
  if (durationSec + 1 < capSeconds) {
    armInterviewCap(sessionId, openaiCallId ?? interview.openaiCallId, capSeconds - durationSec);
    return;
  }

  await hangupOpenAiCall(openaiCallId ?? interview.openaiCallId);
  setTimeout(() => {
    void expireInterviewIfLive(sessionId);
  }, 8000);
}

export function armConnectWatchdog(sessionId: string, openaiCallId: string | null) {
  setTimeout(() => {
    void abortIfNeverLive(sessionId, openaiCallId);
  }, 90000);
}

async function abortIfNeverLive(sessionId: string, openaiCallId: string | null) {
  const interview = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { events: { where: { type: { in: ["connected", "clock_start"] } }, take: 1 } },
  });
  if (!interview || interview.status !== "in_progress" || interview.events.length > 0) return;

  await hangupOpenAiCall(openaiCallId ?? interview.openaiCallId);
  await prisma.interviewSession.update({
    where: { id: interview.id },
    data: { status: "aborted", endedAt: new Date() },
  });
  await prisma.interviewEvent.create({
    data: {
      sessionId,
      type: "connect_timeout",
      payloadJson: { waitedSec: 90 },
    },
  });
}

export async function expireInterviewIfLive(sessionId: string) {
  const interview = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: {
      cost: true,
      role: { select: { interviewMinutes: true } },
      events: { where: { type: "clock_start" }, take: 1 },
    },
  });
  if (!interview || interview.status !== "in_progress" || !interview.startedAt) return;

  const capSeconds = sessionCallSeconds(interview, interview.role.interviewMinutes);
  const durationSec = Math.max(0, Math.round((Date.now() - interview.startedAt.getTime()) / 1000));
  if (durationSec < capSeconds) return;

  await hangupOpenAiCall(interview.openaiCallId);
  const latest = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { cost: true, events: { where: { type: "clock_start" }, take: 1 } },
  });
  if (!latest || latest.status !== "in_progress") return;
  const live = interviewWasLive(latest.transcriptJson) || latest.events.length > 0;
  await prisma.interviewSession.update({
    where: { id: sessionId },
    data: {
      status: live ? "expired" : "aborted",
      endedAt: new Date(),
      durationSec: Math.min(durationSec, capSeconds),
    },
  });

  if (!latest.cost) {
    await prisma.interviewEvent.create({
      data: {
        sessionId,
        type: "cost_unknown",
        payloadJson: { reason: "server_cap" },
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

  if (live) {
    try {
      await scoreInterview(sessionId);
    } catch {
      // Cost row already exists; scoring failure is logged in scoreInterview.
    }
  }
}
