import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readInterviewAudio } from "@/lib/audio-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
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

  const size = file.bytes.length;
  const range = request.headers.get("range");
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= size || end >= size || start > end) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    const chunk = file.bytes.subarray(start, end + 1);
    return new NextResponse(chunk, {
      status: 206,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(chunk.length),
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    },
  });
}
