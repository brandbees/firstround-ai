import { NextResponse } from "next/server";
import { saveInterviewAudio } from "@/lib/audio-store";
import { stampInterviewAudioDuration } from "@/lib/audio-duration";
import { canAccessInterview } from "@/lib/interview-access";
import { prisma } from "@/lib/prisma";

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/x-m4a"];

export async function POST(request: Request) {
  const form = await request.formData();
  const sessionId = String(form.get("sessionId") ?? "");
  const file = form.get("audio");

  if (!sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Audio file is too large" }, { status: 413 });
  }

  const mimeType = file.type.split(";")[0] || "audio/webm";
  if (!ALLOWED.includes(mimeType)) {
    return NextResponse.json({ error: "Unsupported audio type" }, { status: 415 });
  }

  const access = await canAccessInterview(sessionId);
  if (!access.allowed || !access.interview) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const audioUrl = await saveInterviewAudio(sessionId, mimeType, Buffer.from(await file.arrayBuffer()));
  await prisma.interviewSession.update({
    where: { id: sessionId },
    data: { audioUrl },
  });
  const latest = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    select: { durationSec: true, status: true },
  });
  if (latest?.durationSec && latest.status !== "in_progress") {
    await stampInterviewAudioDuration(audioUrl, latest.durationSec).catch(() => undefined);
  }
  await prisma.interviewEvent.create({
    data: {
      sessionId,
      type: "audio_saved",
      payloadJson: { audioUrl, bytes: file.size, mimeType },
    },
  });

  return NextResponse.json({ ok: true, audioUrl });
}
