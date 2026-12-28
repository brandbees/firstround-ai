import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await prisma.$queryRaw`SELECT 1`;
  const turn = Boolean(
    process.env.TURN_URLS?.trim() && process.env.TURN_USERNAME?.trim() && process.env.TURN_CREDENTIAL?.trim(),
  );
  return NextResponse.json({ ok: true, turn });
}
