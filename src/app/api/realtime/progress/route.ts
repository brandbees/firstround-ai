import { NextResponse } from "next/server";
import { canAccessInterview } from "@/lib/interview-access";
import { sessionCallSeconds } from "@/lib/cap";
import type { UsageTotals } from "@/lib/cost";
import {
  rescoreIfSpeechArrived,
  saveInterviewTranscript,
  saveInterviewUsage,
} from "@/lib/interview-progress";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    sessionId?: string;
    transcript?: unknown;
    usage?: UsageTotals;
  };

  if (!body.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const access = await canAccessInterview(body.sessionId);
  if (!access.allowed || !access.interview) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const interview = access.interview;
  await saveInterviewTranscript(interview.id, body.transcript);

  const startedAt = interview.startedAt;
  const durationSec = startedAt
    ? Math.min(
        sessionCallSeconds(interview, interview.candidate.role.interviewMinutes),
        Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000)),
      )
    : 0;
  await saveInterviewUsage(interview.id, body.usage, durationSec);
  await rescoreIfSpeechArrived(interview.id);

  return NextResponse.json({ ok: true });
}
