import { NextResponse } from "next/server";
import { bonusCallSeconds, plannedCallSeconds, sessionCallSeconds } from "@/lib/cap";
import { canAccessInterview } from "@/lib/interview-access";
import { armInterviewCap } from "@/lib/interview-cap";
import { prisma } from "@/lib/prisma";
import { interviewScriptFrom } from "@/lib/role-view";
import { screenIsComplete } from "@/lib/screen-progress";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { sessionId?: string } | null;
  if (!body?.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const access = await canAccessInterview(body.sessionId);
  if (!access.allowed || !access.interview) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const interview = access.interview;
  if (interview.status !== "in_progress") {
    return NextResponse.json({ error: "This call is no longer live" }, { status: 409 });
  }

  const role = await prisma.role.findUnique({
    where: { id: interview.roleId },
    include: { idealProfile: true },
  });
  if (!role) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const planned = plannedCallSeconds(role.interviewMinutes);
  const current = sessionCallSeconds(interview, role.interviewMinutes);
  const maxCap = bonusCallSeconds(planned);
  if (current >= maxCap) {
    return NextResponse.json({ ok: true, capSeconds: current, extended: false });
  }

  const script = interviewScriptFrom(role.idealProfile?.interviewScriptJson);
  if (
    screenIsComplete({
      questions: script.questions,
      rolePlay: script.rolePlay,
      transcript: interview.transcriptJson,
    })
  ) {
    return NextResponse.json({ error: "The screen is already complete" }, { status: 409 });
  }

  const updated = await prisma.interviewSession.update({
    where: { id: interview.id },
    data: { capSeconds: maxCap },
  });
  await prisma.interviewEvent.create({
    data: {
      sessionId: interview.id,
      type: "bonus_granted",
      payloadJson: { plannedSeconds: planned, capSeconds: maxCap },
    },
  });

  const startedAt = updated.startedAt ?? interview.startedAt;
  const elapsed = startedAt ? Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000)) : 0;
  armInterviewCap(interview.id, interview.openaiCallId, Math.max(1, maxCap - elapsed));

  return NextResponse.json({ ok: true, capSeconds: maxCap, extended: true });
}
