import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { plannedCallSeconds, sessionCallSeconds } from "@/lib/cap";
import { interviewIceServers } from "@/lib/ice-servers";
import { candidateReady } from "@/lib/apply-access";
import { candidateSpoke } from "@/lib/score";
import { inviteIsActive } from "@/lib/invite";
import { readApplySession } from "@/lib/apply-cookie";
import { armConnectWatchdog, armInterviewCap } from "@/lib/interview-cap";
import { prisma } from "@/lib/prisma";
import { realtimeInstructions } from "@/lib/realtime-prompt";
import { REALTIME_TURN_DETECTION, REALTIME_TURN_DETECTION_FALLBACK } from "@/lib/realtime-vad";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

const MODEL = "gpt-realtime-2.1-mini";

function sessionConfig(
  instructions: string,
  turnDetection: typeof REALTIME_TURN_DETECTION | typeof REALTIME_TURN_DETECTION_FALLBACK = REALTIME_TURN_DETECTION,
) {
  return {
    type: "realtime",
    model: MODEL,
    instructions,
    audio: {
      input: {
        transcription: {
          model: "gpt-live-transcribe",
          languages: ["en"],
          prompt: "English-only first-round job interview. Transcribe candidate speech in English.",
        },
        turn_detection: turnDetection,
      },
      output: { voice: "marin" },
    },
    truncation: { type: "retention_ratio", retention_ratio: 0.8 },
  };
}

export async function GET() {
  const apply = await readApplySession();
  const manager = await auth();
  if (!apply && !manager?.user?.id) {
    return NextResponse.json({ error: "Start from the invite link" }, { status: 401 });
  }
  return NextResponse.json({ iceServers: interviewIceServers() });
}

export async function POST(request: Request) {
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

  const apply = await readApplySession();
  const manager = await auth();

  let candidateId: string;
  let roleId: string;
  let safetySeed: string;
  let instructions: string;
  let capSeconds: number;

  if (apply) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: apply.candidateId },
      include: { role: { include: { idealProfile: true } } },
    });
    if (
      !candidate ||
      candidate.role.slug !== apply.slug ||
      candidate.role.status !== "open" ||
      candidate.role.slug === SEED_ROLE_SLUG
    ) {
      return NextResponse.json({ error: "This application is not ready" }, { status: 401 });
    }
    if (!inviteIsActive(candidate)) {
      return NextResponse.json({ error: "This screening is invite only" }, { status: 401 });
    }
    if (!candidateReady(candidate)) {
      return NextResponse.json({ error: "Upload your PDF before starting the call" }, { status: 400 });
    }
    const finished = await prisma.interviewSession.findMany({
      where: { candidateId: candidate.id, status: { in: ["completed", "expired"] } },
      select: { transcriptJson: true },
    });
    const locked = finished.some((row) => candidateSpoke(row.transcriptJson)) && !candidate.retryAllowed;
    if (locked) {
      return NextResponse.json({ error: "This screening call is already complete" }, { status: 409 });
    }
    const openCall = await prisma.interviewSession.findFirst({
      where: { candidateId: candidate.id, status: "in_progress" },
      select: { id: true },
    });
    if (openCall) {
      return NextResponse.json({ error: "This screening call is already in progress" }, { status: 409 });
    }
    if (!candidate.consentAt) {
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: { consentAt: new Date() },
      });
    }
    candidateId = candidate.id;
    roleId = candidate.roleId;
    safetySeed = candidate.id;
    capSeconds = plannedCallSeconds(candidate.role.interviewMinutes);
    instructions = realtimeInstructions({
      title: candidate.role.title,
      candidateName: candidate.name,
      scriptJson: candidate.role.idealProfile?.interviewScriptJson,
      capSeconds,
      workMode: candidate.role.workMode,
      location: candidate.role.location,
    });
  } else if (manager?.user?.id) {
    const role =
      (await prisma.role.findFirst({
        where: { ownerId: manager.user.id, status: "open", slug: { not: SEED_ROLE_SLUG } },
        include: { idealProfile: true },
        orderBy: { updatedAt: "desc" },
      })) ??
      (await prisma.role.findFirst({
        where: { ownerId: manager.user.id, slug: { not: SEED_ROLE_SLUG } },
        include: { idealProfile: true },
        orderBy: { updatedAt: "desc" },
      }));
    if (!role) {
      return NextResponse.json({ error: "Open a role before using the test room" }, { status: 400 });
    }
    const candidate = await prisma.candidate.create({
      data: {
        roleId: role.id,
        name: manager.user.name ?? "Test caller",
        email: manager.user.email ?? "tester@local",
        source: "poc",
        consentAt: new Date(),
      },
    });
    candidateId = candidate.id;
    roleId = role.id;
    safetySeed = manager.user.id;
    capSeconds = plannedCallSeconds(role.interviewMinutes);
    instructions = realtimeInstructions({
      title: role.title,
      scriptJson: role.idealProfile?.interviewScriptJson,
      capSeconds,
      workMode: role.workMode,
      location: role.location,
    });
  } else {
    return NextResponse.json({ error: "Start from the invite link" }, { status: 401 });
  }

  const interview = await prisma.interviewSession.create({
    data: {
      candidateId,
      roleId,
      status: "in_progress",
      startedAt: new Date(),
      capSeconds,
    },
  });

  const safetyId = createHash("sha256").update(safetySeed).digest("hex").slice(0, 32);
  const session = sessionConfig(instructions);

  async function openRealtimeCall(config: object) {
    const form = new FormData();
    form.set("sdp", body.sdp ?? "");
    form.set("session", JSON.stringify(config));
    return fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "OpenAI-Safety-Identifier": safetyId,
      },
      body: form,
    });
  }

  const openaiStarted = Date.now();
  let upstream = await openRealtimeCall(session);
  if (!upstream.ok && upstream.status === 400) {
    const fallback = sessionConfig(instructions, REALTIME_TURN_DETECTION_FALLBACK);
    upstream = await openRealtimeCall({
      type: fallback.type,
      model: fallback.model,
      instructions: fallback.instructions,
      audio: fallback.audio,
    });
  }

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
  armConnectWatchdog(interview.id, openaiCallId);
  setTimeout(() => {
    void prisma.interviewSession
      .findUnique({
        where: { id: interview.id },
        select: { status: true, openaiCallId: true, capSeconds: true },
      })
      .then((row) => {
        if (row?.status === "in_progress") {
          armInterviewCap(interview.id, row.openaiCallId, sessionCallSeconds(row, null));
        }
      })
      .catch(() => undefined);
  }, 90000);

  return NextResponse.json({
    sessionId: interview.id,
    sdp: answer,
    startedAt: interview.startedAt,
    capSeconds,
    model: MODEL,
  });
}
