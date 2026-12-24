import { NextResponse } from "next/server";
import { sendDueReminders } from "@/lib/reminders";

export async function POST(request: Request) {
  const secret = process.env.AUTH_SECRET?.trim();
  const header = request.headers.get("authorization") ?? "";
  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }

  const result = await sendDueReminders();
  return NextResponse.json({ ok: true, ...result });
}
