import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const rows = await prisma.interviewCost.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      session: { select: { durationSec: true, status: true, startedAt: true } },
    },
  });

  return NextResponse.json({
    costs: rows.map((row) => ({
      id: row.id,
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      cachedTokens: row.cachedTokens,
      audioSeconds: row.audioSeconds,
      costUsd: Number(row.costUsd),
      status: row.session.status,
      startedAt: row.session.startedAt,
    })),
  });
}
