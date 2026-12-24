import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  buildRolePack,
  persistRolePack,
  presentRolePack,
  rolePackRequestSchema,
} from "@/lib/builder";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not set on the server" }, { status: 503 });
  }

  const parsed = rolePackRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Sentence and the three question answers are required" },
      { status: 400 },
    );
  }

  try {
    const pack = await buildRolePack(parsed.data.sentence, parsed.data.answers);
    const role = parsed.data.persist ? await persistRolePack(session.user.id, pack) : undefined;
    return NextResponse.json(presentRolePack(pack, role));
  } catch (error) {
    console.error("builder.role_pack", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not build the Role Pack" }, { status: 502 });
  }
}
