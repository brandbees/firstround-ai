import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { candidatePayCheck } from "@/lib/pay-check";
import { prisma } from "@/lib/prisma";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

const questionSchema = z.union([
  z.string().trim().min(1).max(400),
  z.object({
    prompt: z.string().trim().min(1).max(400),
    expectedAnswer: z.string().trim().max(400),
  }),
]);

const patchSchema = z.object({
  title: z.string().trim().min(1).max(160),
  workMode: z.enum(["remote", "onsite", "hybrid"]),
  location: z.string().trim().min(1).max(120),
  duties: z.array(z.string().trim().min(1).max(300)).max(12),
  stack: z.array(z.string().trim().min(1).max(120)).max(12),
  experience: z.string().trim().max(400),
  mustHaves: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  experienceSignals: z.array(z.string().trim().min(1).max(300)).max(8),
  redFlags: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  interviewQuestions: z.array(questionSchema).max(8),
  rolePlay: z.string().trim().max(800),
  payAvailabilityCheck: z.string().trim().max(400),
  rubricCategories: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        weight: z.number().int().min(0).max(100),
        whatGoodLooksLike: z.string().trim().max(400),
      }),
    )
    .max(8),
  currency: z.string().trim().min(3).max(8),
  baseMin: z.number().int().min(0),
  baseMax: z.number().int().min(0),
  commissionNotes: z.string().trim().min(1).max(600),
  perks: z.array(z.string().trim().min(1).max(200)).max(12),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    include: { idealProfile: true, compBenchmark: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the Role Pack fields and try again" }, { status: 400 });
  }

  const data = parsed.data;
  const weightTotal = data.rubricCategories.reduce((sum, item) => sum + item.weight, 0);
  if (weightTotal > 100) {
    return NextResponse.json({ error: "Weight total cannot go above 100" }, { status: 400 });
  }
  const baseMin = Math.min(data.baseMin, data.baseMax);
  const baseMax = Math.max(data.baseMin, data.baseMax);
  const rubric =
    role.idealProfile?.rubricJson && typeof role.idealProfile.rubricJson === "object"
      ? (role.idealProfile.rubricJson as Record<string, unknown>)
      : { scale: 100 };
  const existingJd =
    role.idealProfile?.jdJson && typeof role.idealProfile.jdJson === "object"
      ? (role.idealProfile.jdJson as Record<string, unknown>)
      : {};
  const questions = data.interviewQuestions.map((item) =>
    typeof item === "string" ? { prompt: item, expectedAnswer: "" } : item,
  );

  await prisma.$transaction([
    prisma.role.update({
      where: { id: role.id },
      data: {
        title: data.title,
        workMode: data.workMode,
        location: data.location,
      },
    }),
    prisma.idealProfile.upsert({
      where: { roleId: role.id },
      update: {
        mustHavesJson: data.mustHaves,
        redFlagsJson: data.redFlags,
        jdJson: {
          ...existingJd,
          duties: data.duties,
          stack: data.stack,
          experience: data.experience,
        },
        rubricJson: {
          ...rubric,
          experienceSignals: data.experienceSignals,
          categories: data.rubricCategories.length > 0 ? data.rubricCategories : rubric.categories ?? [],
        },
        interviewScriptJson: {
          questions,
          rolePlay: data.rolePlay,
          payAvailabilityCheck: candidatePayCheck(data.payAvailabilityCheck),
        },
      },
      create: {
        roleId: role.id,
        mustHavesJson: data.mustHaves,
        redFlagsJson: data.redFlags,
        jdJson: {
          duties: data.duties,
          stack: data.stack,
          experience: data.experience,
        },
        rubricJson: {
          scale: 100,
          experienceSignals: data.experienceSignals,
          categories: data.rubricCategories,
        },
        interviewScriptJson: {
          questions,
          rolePlay: data.rolePlay,
          payAvailabilityCheck: candidatePayCheck(data.payAvailabilityCheck),
        },
      },
    }),
    prisma.compBenchmark.upsert({
      where: { roleId: role.id },
      update: {
        currency: data.currency.toUpperCase(),
        baseMin,
        baseMax,
        commissionNotes: data.commissionNotes,
        perksJson: data.perks,
        isEstimate: true,
      },
      create: {
        roleId: role.id,
        currency: data.currency.toUpperCase(),
        baseMin,
        baseMax,
        commissionNotes: data.commissionNotes,
        perksJson: data.perks,
        sourcesJson: ["AI estimate"],
        isEstimate: true,
      },
    }),
    prisma.auditLog.create({
      data: {
        actor: session.user.id,
        action: "role.update",
        entity: role.id,
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, ownerId: true, slug: true, title: true },
  });
  if (!role || role.ownerId !== session.user.id || role.slug === SEED_ROLE_SLUG) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.role.delete({ where: { id: role.id } }),
    prisma.auditLog.create({
      data: {
        actor: session.user.id,
        action: "role.delete",
        entity: role.id,
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
