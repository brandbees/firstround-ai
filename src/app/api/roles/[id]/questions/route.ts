import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { refreshExpectedAnswers } from "@/lib/builder";
import { prisma } from "@/lib/prisma";
import { sanitizeInterviewQuestions } from "@/lib/interview-script";
import { asStringList, jdFrom } from "@/lib/role-view";

export const maxDuration = 120;

const bodySchema = z.object({
  interviewQuestions: z
    .array(
      z.object({
        prompt: z.string().trim().min(1).max(400),
        expectedAnswer: z.string().trim().max(400),
      }),
    )
    .min(1)
    .max(20),
  rolePlay: z.string().trim().max(800),
  payAvailabilityCheck: z.string().trim().max(400),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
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
    include: { idealProfile: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the interview questions and try again" }, { status: 400 });
  }

  const jd = jdFrom(role.idealProfile?.jdJson);
  try {
    const questions = await refreshExpectedAnswers({
      title: role.title,
      duties: jd.duties,
      mustHaves: asStringList(role.idealProfile?.mustHavesJson),
      questions: sanitizeInterviewQuestions(parsed.data.interviewQuestions),
    });
    await prisma.idealProfile.upsert({
      where: { roleId: role.id },
      update: {
        interviewScriptJson: {
          questions,
          rolePlay: parsed.data.rolePlay,
          payAvailabilityCheck: parsed.data.payAvailabilityCheck,
        },
      },
      create: {
        roleId: role.id,
        mustHavesJson: [],
        redFlagsJson: [],
        rubricJson: { scale: 100, categories: [] },
        interviewScriptJson: {
          questions,
          rolePlay: parsed.data.rolePlay,
          payAvailabilityCheck: parsed.data.payAvailabilityCheck,
        },
      },
    });
    await prisma.auditLog.create({
      data: {
        actor: session.user.id,
        action: "role.questions",
        entity: role.id,
      },
    });
    return NextResponse.json({ ok: true, questions });
  } catch (error) {
    console.error("roles.questions", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not update expected answers" }, { status: 502 });
  }
}
