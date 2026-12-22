import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { interviewCapSeconds } from "@/lib/cap";
import { prisma } from "@/lib/prisma";

const MODEL = "gpt-realtime-2.1-mini";

const SESSION_CONFIG = {
  type: "realtime",
  model: MODEL,
  instructions:
    "You are a calm recruiter running a short screening call. Speak briefly. Ask one question at a time. Confirm the person can hear you, then ask about recent outbound closing work. Keep answers short.",
  audio: {
    input: {
      transcription: { model: "gpt-live-transcribe", languages: ["en"] },
      turn_detection: { type: "server_vad" },
    },
    output: { voice: "marin" },
  },
};

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not set on the server" }, { status: 503 });
  }

  const body = (await request.json()) as { sdp?: string; consent?: boolean };
  if (!body.consent) {
    return NextResponse.json({ error: "Recording consent is required" }, { status: 400 });
  }
  if (!body.sdp?.trim()) {
    return NextResponse.json({ error: "SDP offer is required" }, { status: 400 });
  }

  const role = await prisma.role.findUnique({
    where: { slug: "brandbees-head-of-sales" },
  });
  if (!role) {
    return NextResponse.json({ error: "Role is not seeded" }, { status: 500 });
  }

  const candidate = await prisma.candidate.create({
    data: {
      roleId: role.id,
      name: session.user.name ?? "Day 1 tester",
      email: session.user.email ?? "tester@local",
      source: "poc",
      consentAt: new Date(),
    },
  });

  const interview = await prisma.interviewSession.create({
    data: {
      candidateId: candidate.id,
      roleId: role.id,
      status: "in_progress",
      startedAt: new Date(),
    },
  });

  const form = new FormData();
  form.set("sdp", body.sdp);
  form.set("session", JSON.stringify(SESSION_CONFIG));

  const safetyId = createHash("sha256").update(session.user.id).digest("hex").slice(0, 32);

  const openaiStarted = Date.now();
  const upstream = await fetch("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "OpenAI-Safety-Identifier": safetyId,
    },
    body: form,
  });

  const answer = await upstream.text();
  if (!upstream.ok) {
    await prisma.interviewSession.update({
      where: { id: interview.id },
      data: { status: "aborted", endedAt: new Date() },
    });
    await prisma.interviewEvent.create({
      data: {
        sessionId: interview.id,
        type: "openai_error",
        payloadJson: { status: upstream.status },
      },
    });
    return NextResponse.json({ error: "Could not start the voice session" }, { status: 502 });
  }

  const location = upstream.headers.get("Location");
  const openaiCallId = location?.split("/").pop() ?? null;

  await prisma.interviewSession.update({
    where: { id: interview.id },
    data: { openaiCallId },
  });
  await prisma.interviewEvent.create({
    data: {
      sessionId: interview.id,
      type: "start",
      payloadJson: { model: MODEL, openaiMs: Date.now() - openaiStarted },
    },
  });

  return NextResponse.json({
    sessionId: interview.id,
    sdp: answer,
    startedAt: interview.startedAt,
    capSeconds: interviewCapSeconds(),
    model: MODEL,
  });
}
