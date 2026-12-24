import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readInterviewAudio } from "@/lib/audio-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const interview = await prisma.interviewSession.findUnique({
    where: { id },
    include: { candidate: { include: { role: true } } },
  });
  if (!interview || interview.candidate.role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  const file = await readInterviewAudio(interview.audioUrl);
  if (!file) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.length),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    },
  });
}
