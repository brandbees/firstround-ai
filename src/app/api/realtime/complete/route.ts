import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { interviewCapSeconds } from "@/lib/cap";
import { costUsd, emptyUsage, type UsageTotals } from "@/lib/cost";

const MODEL = "gpt-realtime-2.1-mini";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const body = (await request.json()) as {
    sessionId?: string;
    transcript?: unknown;
    usage?: UsageTotals;
    endedReason?: "user" | "cap" | "error";
    measure?: {
      connectMs?: number;
      device?: string;
      userAgent?: string;
      viewport?: string;
    };
  };

  if (!body.sessionId) {
    return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  }

  const interview = await prisma.interviewSession.findUnique({
    where: { id: body.sessionId },
  });
  if (!interview?.startedAt) {
    return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  }

  const endedAt = new Date();
  const capSeconds = interviewCapSeconds();
  const durationSec = Math.max(
    0,
    Math.round((endedAt.getTime() - interview.startedAt.getTime()) / 1000),
  );
  const overCap = durationSec > capSeconds + 5;
  const status = overCap || body.endedReason === "cap" ? "expired" : "completed";
  const usage = body.usage ?? emptyUsage();
  const usd = costUsd(MODEL, usage);

  await prisma.interviewSession.update({
    where: { id: interview.id },
    data: {
      status,
      endedAt,
      durationSec: Math.min(durationSec, capSeconds),
      transcriptJson: body.transcript ?? [],
    },
  });

  await prisma.interviewCost.upsert({
    where: { interviewSessionId: interview.id },
    update: {
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: Math.min(durationSec, capSeconds),
      costUsd: usd,
      rawUsageJson: usage,
    },
    create: {
      interviewSessionId: interview.id,
      model: MODEL,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedTokens: usage.cachedTokens,
      audioSeconds: Math.min(durationSec, capSeconds),
      costUsd: usd,
      rawUsageJson: usage,
    },
  });

  await prisma.interviewEvent.create({
    data: {
      sessionId: interview.id,
      type: overCap ? "cap" : "complete",
      payloadJson: { durationSec, costUsd: usd, endedReason: body.endedReason ?? "user" },
    },
  });

  if (body.measure) {
    const connectMs =
      typeof body.measure.connectMs === "number" && Number.isFinite(body.measure.connectMs)
        ? Math.max(0, Math.round(body.measure.connectMs))
        : null;
    await prisma.interviewEvent.create({
      data: {
        sessionId: interview.id,
        type: "measure",
        payloadJson: {
          connectMs,
          device: String(body.measure.device ?? "unknown").slice(0, 32),
          userAgent: String(body.measure.userAgent ?? "").slice(0, 240),
          viewport: String(body.measure.viewport ?? "").slice(0, 32),
        },
      },
    });
  }

  return NextResponse.json({
    ok: true,
    durationSec: Math.min(durationSec, capSeconds),
    costUsd: usd,
    status,
  });
}
