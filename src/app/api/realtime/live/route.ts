import { NextResponse } from "next/server";
import { canAccessInterview } from "@/lib/interview-access";
import { sessionCallSeconds } from "@/lib/cap";
import { armInterviewCap } from "@/lib/interview-cap";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const body = (await request.json()) as { sessionId?: string; phase?: "connected" | "live" };
  if (!body.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const access = await canAccessInterview(body.sessionId);
  if (!access.allowed || !access.interview) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const interview = access.interview;
  if (interview.status !== "in_progress") {
    return NextResponse.json({ ok: true, startedAt: interview.startedAt });
  }

  if (body.phase === "connected") {
    const alreadyConnected = await prisma.interviewEvent.findFirst({
      where: { sessionId: interview.id, type: "connected" },
      select: { id: true },
    });
    if (!alreadyConnected) {
      await prisma.interviewEvent.create({
        data: { sessionId: interview.id, type: "connected", payloadJson: {} },
      });
    }
    return NextResponse.json({ ok: true, startedAt: interview.startedAt });
  }

  const alreadyLive = await prisma.interviewEvent.findFirst({
    where: { sessionId: interview.id, type: "clock_start" },
    select: { id: true },
  });
  if (alreadyLive) {
    return NextResponse.json({ ok: true, startedAt: interview.startedAt });
  }

  const startedAt = new Date();
  await prisma.interviewSession.update({
    where: { id: interview.id },
    data: { startedAt },
  });
  if (interview.candidate.retryAllowed) {
    await prisma.candidate.update({
      where: { id: interview.candidateId },
      data: { retryAllowed: false },
    });
  }
  await prisma.interviewEvent.create({
    data: {
      sessionId: interview.id,
      type: "clock_start",
      payloadJson: { startedAt: startedAt.toISOString() },
    },
  });
  armInterviewCap(
    interview.id,
    interview.openaiCallId,
    sessionCallSeconds(interview, interview.candidate.role.interviewMinutes),
  );

  return NextResponse.json({ ok: true, startedAt });
}
