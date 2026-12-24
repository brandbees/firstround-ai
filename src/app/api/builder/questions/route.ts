import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildQuestions, sentenceSchema } from "@/lib/builder";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not set on the server" }, { status: 503 });
  }

  const parsed = sentenceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "A one-line role sentence is required" }, { status: 400 });
  }

  try {
    const result = await buildQuestions(parsed.data.sentence);
    return NextResponse.json({
      sentence: parsed.data.sentence,
      questions: result.questions,
    });
  } catch (error) {
    console.error("builder.questions", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not build the three questions" }, { status: 502 });
  }
}
