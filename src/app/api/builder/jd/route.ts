import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildRoleJd, jdRequestSchema, persistRoleJd } from "@/lib/builder";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not set on the server" }, { status: 503 });
  }

  const parsed = jdRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Add the brief, location, work mode, and years" }, { status: 400 });
  }

  try {
    const jd = await buildRoleJd(parsed.data);
    const role = await persistRoleJd(session.user.id, parsed.data.need, jd, parsed.data.experienceYears);
    return NextResponse.json({ role: { id: role.id, slug: role.slug, title: role.title } });
  } catch (error) {
    console.error("builder.jd", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not draft the JD" }, { status: 502 });
  }
}
