import { NextResponse } from "next/server";
import { saveInterviewAudio } from "@/lib/audio-store";
import { stampInterviewAudioDuration } from "@/lib/audio-duration";
import { canAccessInterview } from "@/lib/interview-access";
import { prisma } from "@/lib/prisma";

export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/x-m4a"];
const writes = new Map<string, Promise<void>>();

async function withAudioLock<T>(sessionId: string, work: () => Promise<T>) {
  const previous = writes.get(sessionId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current).catch(() => current);
  writes.set(sessionId, chained);
  await previous.catch(() => undefined);
  try {
    return await work();
  } finally {
    release();
    if (writes.get(sessionId) === chained) writes.delete(sessionId);
  }
}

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

  const bytes = Buffer.from(await file.arrayBuffer());
  const audioUrl = await withAudioLock(sessionId, async () => {
    const saved = await saveInterviewAudio(sessionId, mimeType, bytes);
    await prisma.interviewSession.update({
      where: { id: sessionId },
      data: { audioUrl: saved },
    });
    const latest = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      select: { durationSec: true, status: true },
    });
    if (latest?.durationSec && latest.status !== "in_progress") {
      await stampInterviewAudioDuration(saved, latest.durationSec).catch(() => undefined);
    }
    await prisma.interviewEvent.create({
      data: {
        sessionId,
        type: "audio_saved",
        payloadJson: { audioUrl: saved, bytes: file.size, mimeType },
      },
    });
    return saved;
  });

  return NextResponse.json({ ok: true, audioUrl });
}
