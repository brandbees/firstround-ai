import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

const questionSchema = z.union([
  z.string().trim().min(1).max(400),
  z.object({
    prompt: z.string().trim().min(1).max(400),
    expectedAnswer: z.string().trim().max(400),
  }),
]);

const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  weight: z.number().int().min(0).max(100),
  whatGoodLooksLike: z.string().trim().max(400),
});

const jdSchema = z.object({
  section: z.literal("jd"),
  title: z.string().trim().min(1).max(160),
  workMode: z.enum(["remote", "onsite", "hybrid"]),
  location: z.string().trim().min(1).max(120),
  duties: z.array(z.string().trim().min(1).max(300)).max(12),
  stack: z.array(z.string().trim().min(1).max(120)).max(12),
  experience: z.string().trim().max(400),
  mustHaves: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  redFlags: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  currency: z.string().trim().min(3).max(8),
  baseMin: z.number().int().min(0),
  baseMax: z.number().int().min(0),
  commissionNotes: z.string().trim().min(1).max(600),
  perks: z.array(z.string().trim().min(1).max(200)).max(12),
  interviewMinutes: z.union([z.literal(7), z.literal(15), z.literal(30)]),
});

const questionsSchema = z.object({
  section: z.literal("questions"),
  interviewQuestions: z.array(questionSchema).min(1).max(20),
  rolePlay: z.string().trim().max(800),
  payAvailabilityCheck: z.string().trim().max(400),
});

const scoringSchema = z.object({
  section: z.literal("scoring"),
  experienceSignals: z.array(z.string().trim().min(1).max(300)).max(8),
  rubricCategories: z.array(categorySchema).min(1).max(8),
});

const fullSchema = z.object({
  title: z.string().trim().min(1).max(160),
  workMode: z.enum(["remote", "onsite", "hybrid"]),
  location: z.string().trim().min(1).max(120),
  duties: z.array(z.string().trim().min(1).max(300)).max(12),
  stack: z.array(z.string().trim().min(1).max(120)).max(12),
  experience: z.string().trim().max(400),
  mustHaves: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  experienceSignals: z.array(z.string().trim().min(1).max(300)).max(8),
  redFlags: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  interviewQuestions: z.array(questionSchema).max(20),
  rolePlay: z.string().trim().max(800),
  payAvailabilityCheck: z.string().trim().max(400),
  rubricCategories: z.array(categorySchema).max(8),
  currency: z.string().trim().min(3).max(8),
  baseMin: z.number().int().min(0),
  baseMax: z.number().int().min(0),
  commissionNotes: z.string().trim().min(1).max(600),
  perks: z.array(z.string().trim().min(1).max(200)).max(12),
});

function asQuestions(value: z.infer<typeof questionSchema>[]) {
  return value.map((item) => (typeof item === "string" ? { prompt: item, expectedAnswer: "" } : item));
}

async function loadOwnedRole(id: string, ownerId: string) {
  return prisma.role.findUnique({
    where: { id },
    include: { idealProfile: true, compBenchmark: true },
  }).then((role) => (role && role.ownerId === ownerId ? role : null));
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await loadOwnedRole(id, session.user.id);
  if (!role) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const section = body && typeof body === "object" && "section" in body ? (body as { section?: unknown }).section : null;
  const existingJd =
    role.idealProfile?.jdJson && typeof role.idealProfile.jdJson === "object"
      ? (role.idealProfile.jdJson as Record<string, unknown>)
      : {};
  const rubric =
    role.idealProfile?.rubricJson && typeof role.idealProfile.rubricJson === "object"
      ? (role.idealProfile.rubricJson as Record<string, unknown>)
      : { scale: 100 };

  if (section === "jd") {
    const parsed = jdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Check the JD fields and try again" }, { status: 400 });
    }
    const data = parsed.data;
    const baseMin = Math.min(data.baseMin, data.baseMax);
    const baseMax = Math.max(data.baseMin, data.baseMax);
    await prisma.$transaction([
      prisma.role.update({
        where: { id: role.id },
        data: {
          title: data.title,
          workMode: data.workMode,
          location: data.location,
          interviewMinutes: data.interviewMinutes,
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
        },
        create: {
          roleId: role.id,
          mustHavesJson: data.mustHaves,
          redFlagsJson: data.redFlags,
          jdJson: { duties: data.duties, stack: data.stack, experience: data.experience },
          rubricJson: { scale: 100, categories: [] },
          interviewScriptJson: { questions: [], rolePlay: "", payAvailabilityCheck: "" },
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
        data: { actor: session.user.id, action: "role.update", entity: role.id },
      }),
    ]);
    return NextResponse.json({ ok: true });
  }

  if (section === "questions") {
    const parsed = questionsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Check the interview questions and try again" }, { status: 400 });
    }
    const questions = asQuestions(parsed.data.interviewQuestions);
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
      data: { actor: session.user.id, action: "role.update", entity: role.id },
    });
    return NextResponse.json({ ok: true, questions });
  }

  if (section === "scoring") {
    const parsed = scoringSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Check the scoring fields and try again" }, { status: 400 });
    }
    const weightTotal = parsed.data.rubricCategories.reduce((sum, item) => sum + item.weight, 0);
    if (weightTotal > 100) {
      return NextResponse.json({ error: "Weight total cannot go above 100" }, { status: 400 });
    }
    await prisma.idealProfile.upsert({
      where: { roleId: role.id },
      update: {
        rubricJson: {
          ...rubric,
          experienceSignals: parsed.data.experienceSignals,
          categories: parsed.data.rubricCategories,
        },
      },
      create: {
        roleId: role.id,
        mustHavesJson: [],
        redFlagsJson: [],
        interviewScriptJson: { questions: [], rolePlay: "", payAvailabilityCheck: "" },
        rubricJson: {
          scale: 100,
          experienceSignals: parsed.data.experienceSignals,
          categories: parsed.data.rubricCategories,
        },
      },
    });
    await prisma.auditLog.create({
      data: { actor: session.user.id, action: "role.update", entity: role.id },
    });
    return NextResponse.json({ ok: true });
  }

  const parsed = fullSchema.safeParse(body);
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
  const questions = asQuestions(data.interviewQuestions);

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
          payAvailabilityCheck: data.payAvailabilityCheck,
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
          payAvailabilityCheck: data.payAvailabilityCheck,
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
