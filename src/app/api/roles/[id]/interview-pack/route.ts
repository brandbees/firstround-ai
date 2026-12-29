import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildInterviewPack, persistInterviewPack } from "@/lib/builder";
import { asStringList, jdFrom } from "@/lib/role-view";

export const maxDuration = 90;

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not set on the server" }, { status: 503 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    include: { idealProfile: true, compBenchmark: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const jd = jdFrom(role.idealProfile?.jdJson);
  const mustHaves = asStringList(role.idealProfile?.mustHavesJson);
  const redFlags = asStringList(role.idealProfile?.redFlagsJson);
  if (jd.duties.length < 3 || !jd.experience || mustHaves.length < 2 || redFlags.length < 2) {
    return NextResponse.json({ error: "Save the JD before building questions" }, { status: 400 });
  }

  try {
    const pack = await buildInterviewPack({
      title: role.title,
      workMode: role.workMode,
      location: role.location,
      duties: jd.duties,
      stack: jd.stack,
      experience: jd.experience,
      mustHaves,
      redFlags,
      baseMin: role.compBenchmark?.baseMin ?? 0,
      baseMax: role.compBenchmark?.baseMax ?? 0,
      currency: role.compBenchmark?.currency ?? "PKR",
      commissionNotes: role.compBenchmark?.commissionNotes ?? "AI estimate",
      interviewMinutes: role.interviewMinutes,
    });
    await persistInterviewPack(role.id, pack);
    await prisma.auditLog.create({
      data: {
        actor: session.user.id,
        action: "role.interview_pack",
        entity: role.id,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("roles.interview_pack", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not build questions and scoring" }, { status: 502 });
  }
}
