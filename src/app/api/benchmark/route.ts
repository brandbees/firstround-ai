import { NextResponse } from "next/server";
import { buildPayEstimate, payEstimateRequestSchema } from "@/lib/builder";
import { allowRate, requestIp } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "Pay estimates are not available right now" }, { status: 503 });
  }

  if (!allowRate(`benchmark:${requestIp(request)}`, 6, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Wait a few minutes, then try again" }, { status: 429 });
  }

  const parsed = payEstimateRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Write a short role sentence first" }, { status: 400 });
  }

  try {
    const estimate = await buildPayEstimate(parsed.data.sentence);
    return NextResponse.json({ estimate });
  } catch (error) {
    console.error("benchmark.estimate", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not build that estimate" }, { status: 502 });
  }
}
