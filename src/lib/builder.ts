import { z } from "zod";
import { completeJson } from "@/lib/openai-json";
import { candidatePayCheck, spokenPayCheck as buildSpokenPayCheck } from "@/lib/pay-check";
import { normalizeInterviewMinutes, packQuestionRange } from "@/lib/interview-plan";
import { sanitizeInterviewPrompt, sanitizeInterviewQuestions } from "@/lib/interview-script";
import { prisma } from "@/lib/prisma";
import type { WorkMode } from "@/generated/prisma/client";

export const sentenceSchema = z.object({
  sentence: z.string().trim().min(8).max(240),
});

const optionSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(160),
});

export const questionsResultSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.enum(["work_mode_location", "seniority_budget", "dealbreakers"]),
        prompt: z.string().min(1).max(200),
        select: z.enum(["one", "up_to_three"]),
        options: z.array(optionSchema).min(3).max(6),
      }),
    )
    .length(3),
});

export const answersSchema = z.object({
  workModeLocation: z.string().trim().min(1).max(160),
  seniorityBudget: z.string().trim().min(1).max(160),
  dealbreakers: z.array(z.string().trim().min(1).max(160)).min(1).max(3),
});

export const rolePackRequestSchema = sentenceSchema.extend({
  answers: answersSchema,
  persist: z.boolean().optional().default(true),
});

const rolePackModelSchema = z.object({
  title: z.string().min(1).max(160),
  workMode: z.enum(["remote", "onsite", "hybrid"]),
  location: z.string().min(1).max(120),
  mustHaves: z.array(z.string().min(1).max(300)).min(3).max(8),
  experienceSignals: z.array(z.string().min(1).max(300)).min(2).max(6),
  redFlags: z.array(z.string().min(1).max(300)).min(3).max(8),
  rubric: z.object({
    scale: z.literal(100),
    categories: z
      .array(
        z.object({
          name: z.string().min(1).max(120),
          weight: z.number().int().min(5).max(50),
          whatGoodLooksLike: z.string().min(1).max(400),
        }),
      )
      .min(3)
      .max(6),
  }),
  interviewScript: z.object({
    questions: z.array(z.string().min(1).max(400)).min(4).max(5),
    rolePlay: z.string().min(1).max(800),
    payAvailabilityCheck: z.string().min(1).max(400),
  }),
  benchmark: z.object({
    currency: z.string().min(3).max(8),
    market: z.string().min(1).max(120),
    workMode: z.enum(["remote", "onsite", "hybrid"]),
    baseMin: z.number().int().min(0),
    baseMax: z.number().int().min(0),
    commissionNotes: z.string().min(1).max(600),
    perks: z.array(z.string().min(1).max(200)).min(1).max(8),
    sources: z.array(z.string().min(1).max(240)).min(1).max(4),
  }),
});

export type BuilderQuestions = z.infer<typeof questionsResultSchema>;
export type RolePackModel = z.infer<typeof rolePackModelSchema>;

const QUESTIONS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "prompt", "select", "options"],
        properties: {
          id: {
            type: "string",
            enum: ["work_mode_location", "seniority_budget", "dealbreakers"],
          },
          prompt: { type: "string" },
          select: { type: "string", enum: ["one", "up_to_three"] },
          options: {
            type: "array",
            minItems: 3,
            maxItems: 6,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "label"],
              properties: {
                id: { type: "string" },
                label: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
} as const;

const ROLE_PACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "workMode",
    "location",
    "mustHaves",
    "experienceSignals",
    "redFlags",
    "rubric",
    "interviewScript",
    "benchmark",
  ],
  properties: {
    title: { type: "string" },
    workMode: { type: "string", enum: ["remote", "onsite", "hybrid"] },
    location: { type: "string" },
    mustHaves: { type: "array", minItems: 3, maxItems: 8, items: { type: "string" } },
    experienceSignals: { type: "array", minItems: 2, maxItems: 6, items: { type: "string" } },
    redFlags: { type: "array", minItems: 3, maxItems: 8, items: { type: "string" } },
    rubric: {
      type: "object",
      additionalProperties: false,
      required: ["scale", "categories"],
      properties: {
        scale: { type: "integer", enum: [100] },
        categories: {
          type: "array",
          minItems: 3,
          maxItems: 6,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "weight", "whatGoodLooksLike"],
            properties: {
              name: { type: "string" },
              weight: { type: "integer" },
              whatGoodLooksLike: { type: "string" },
            },
          },
        },
      },
    },
    interviewScript: {
      type: "object",
      additionalProperties: false,
      required: ["questions", "rolePlay", "payAvailabilityCheck"],
      properties: {
        questions: { type: "array", minItems: 4, maxItems: 5, items: { type: "string" } },
        rolePlay: { type: "string" },
        payAvailabilityCheck: { type: "string" },
      },
    },
    benchmark: {
      type: "object",
      additionalProperties: false,
      required: [
        "currency",
        "market",
        "workMode",
        "baseMin",
        "baseMax",
        "commissionNotes",
        "perks",
        "sources",
      ],
      properties: {
        currency: { type: "string" },
        market: { type: "string" },
        workMode: { type: "string", enum: ["remote", "onsite", "hybrid"] },
        baseMin: { type: "integer" },
        baseMax: { type: "integer" },
        commissionNotes: { type: "string" },
        perks: { type: "array", minItems: 1, maxItems: 8, items: { type: "string" } },
        sources: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" } },
      },
    },
  },
} as const;

function slugify(title: string) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "role";
}

async function uniqueSlug(title: string) {
  const base = slugify(title);
  for (let i = 0; i < 8; i += 1) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const existing = await prisma.role.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function buildQuestions(sentence: string): Promise<BuilderQuestions> {
  const raw = await completeJson<unknown>({
    name: "builder_questions",
    schema: QUESTIONS_SCHEMA,
    instructions: [
      "You help a hiring manager define one open role.",
      "Return exactly three clickable questions, in this order:",
      "1) work_mode_location — work mode and city/country. select=one.",
      "2) seniority_budget — seniority plus monthly pay band. select=one.",
      "3) dealbreakers — top instant disqualifiers for this role. select=up_to_three.",
      "Make options specific to the sentence. Short labels a manager can click.",
      "Do not mention LinkedIn automation, scraping, or unofficial tools.",
    ].join(" "),
    input: `Role sentence: ${sentence}`,
  });

  return questionsResultSchema.parse(raw);
}

export async function buildRolePack(sentence: string, answers: z.infer<typeof answersSchema>) {
  const raw = await completeJson<unknown>({
    name: "builder_role_pack",
    schema: ROLE_PACK_SCHEMA,
    instructions: [
      "Build a usable hiring Role Pack from the manager sentence and three answers.",
      "Must-haves and red flags must be specific to this role, not generic HR filler.",
      "Interview script: 4 or 5 structured questions, one ~2-minute live scenario, and a pay/availability check.",
      "Salary, commission, and perks are an AI estimate only. Name currency, market, and work mode.",
      "Use whole monthly base numbers. If Pakistan is implied, prefer PKR unless the answers say otherwise.",
      "Rubric weights should total about 100. scale is 100.",
      "If the role is outbound B2B sales, include signals like discovery, closing, and price pushback.",
      "Do not invent licensed market data. sources should say AI estimate.",
    ].join(" "),
    input: JSON.stringify({ sentence, answers }),
  });

  const pack = rolePackModelSchema.parse(clipRolePack(raw));
  if (pack.benchmark.baseMax < pack.benchmark.baseMin) {
    const swap = pack.benchmark.baseMin;
    pack.benchmark.baseMin = pack.benchmark.baseMax;
    pack.benchmark.baseMax = swap;
  }
  return pack;
}

export const payEstimateRequestSchema = z.object({
  sentence: z.string().trim().min(8).max(240),
});

const payEstimateModelSchema = z.object({
  title: z.string().min(1).max(160),
  workMode: z.enum(["remote", "onsite", "hybrid"]),
  location: z.string().min(1).max(120),
  currency: z.string().min(3).max(8),
  market: z.string().min(1).max(120),
  baseMin: z.number().int().min(0),
  baseMax: z.number().int().min(0),
  commissionNotes: z.string().min(1).max(600),
  perks: z.array(z.string().min(1).max(200)).min(1).max(8),
  sources: z.array(z.string().min(1).max(240)).min(1).max(4),
});

export type PayEstimate = z.infer<typeof payEstimateModelSchema> & {
  label: "AI estimate";
  isEstimate: true;
};

const PAY_ESTIMATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "workMode",
    "location",
    "currency",
    "market",
    "baseMin",
    "baseMax",
    "commissionNotes",
    "perks",
    "sources",
  ],
  properties: {
    title: { type: "string", minLength: 3, maxLength: 160 },
    workMode: { type: "string", enum: ["remote", "onsite", "hybrid"] },
    location: { type: "string", minLength: 2, maxLength: 120 },
    currency: { type: "string", minLength: 3, maxLength: 8 },
    market: { type: "string", minLength: 2, maxLength: 120 },
    baseMin: { type: "integer", minimum: 0 },
    baseMax: { type: "integer", minimum: 0 },
    commissionNotes: { type: "string", minLength: 8, maxLength: 600 },
    perks: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: { type: "string", minLength: 2, maxLength: 200 },
    },
    sources: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: { type: "string", minLength: 4, maxLength: 240 },
    },
  },
};

export async function buildPayEstimate(sentence: string): Promise<PayEstimate> {
  const raw = await completeJson<unknown>({
    name: "public_pay_estimate",
    schema: PAY_ESTIMATE_SCHEMA,
    instructions: [
      "Estimate monthly pay for the role in the sentence.",
      "Name currency, market, and work mode. Use whole monthly base numbers.",
      "If Pakistan is implied, prefer PKR unless the sentence says otherwise.",
      "Salary, commission, and perks are an AI estimate only.",
      "Do not invent licensed market data. sources should say AI estimate.",
      "Do not create a job description or interview script.",
    ].join(" "),
    input: `Role sentence: ${sentence}`,
  });

  const parsed = payEstimateModelSchema.parse({
    ...(typeof raw === "object" && raw ? raw : {}),
    title: clip((raw as { title?: unknown }).title, 160),
    location: clipWords((raw as { location?: unknown }).location, 120),
    market: clip((raw as { market?: unknown }).market, 120),
    currency:
      typeof (raw as { currency?: unknown }).currency === "string"
        ? clip((raw as { currency?: unknown }).currency, 8)
        : inferPayCurrency(
            String((raw as { location?: unknown }).location ?? ""),
            String((raw as { market?: unknown }).market ?? ""),
          ),
    commissionNotes: clip((raw as { commissionNotes?: unknown }).commissionNotes, 600),
    perks: clipList((raw as { perks?: unknown }).perks, 200),
    sources: clipList((raw as { sources?: unknown }).sources, 240),
  });

  if (parsed.baseMax < parsed.baseMin) {
    const swap = parsed.baseMin;
    parsed.baseMin = parsed.baseMax;
    parsed.baseMax = swap;
  }

  return {
    ...parsed,
    currency: parsed.currency || inferPayCurrency(parsed.location, parsed.market),
    label: "AI estimate",
    isEstimate: true,
  };
}

function clip(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : value;
}

function clipWords(value: unknown, max: number) {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (text.length <= max) return text;
  const sliced = text.slice(0, max);
  const cut = sliced.lastIndexOf(" ");
  const next = (cut >= Math.floor(max * 0.5) ? sliced.slice(0, cut) : sliced).trim();
  return next.replace(/[.,;:]+$/, "");
}

export function inferPayCurrency(location: string, market: string, fallback = "PKR") {
  const text = `${location} ${market}`.toLowerCase();
  if (/\b(usd|united states|u\.s\.a?|usa|austin|texas)\b/.test(text) || /(^|[^a-z])us([^a-z]|$)/.test(text)) {
    return "USD";
  }
  if (/\b(gbp|united kingdom|england|london)\b/.test(text) || /(^|[^a-z])uk([^a-z]|$)/.test(text)) {
    return "GBP";
  }
  if (/\b(eur|eurozone|european union)\b/.test(text) || /(^|[^a-z])eu([^a-z]|$)/.test(text)) {
    return "EUR";
  }
  if (/\b(aed|uae|dubai)\b/.test(text)) return "AED";
  return fallback;
}

function spokenPayCheck(input: {
  workMode: string;
  location: string;
  currency: string;
  baseMin: number;
  baseMax: number;
}) {
  return candidatePayCheck(
    buildSpokenPayCheck({ workMode: input.workMode, location: input.location }),
  );
}

function clipList(value: unknown, max: number) {
  return Array.isArray(value) ? value.map((item) => clip(item, max)) : value;
}

function clipRolePack(raw: unknown) {
  if (!raw || typeof raw !== "object") return raw;
  const pack = raw as Record<string, unknown>;
  const rubric = pack.rubric && typeof pack.rubric === "object" ? (pack.rubric as Record<string, unknown>) : null;
  const script =
    pack.interviewScript && typeof pack.interviewScript === "object"
      ? (pack.interviewScript as Record<string, unknown>)
      : null;
  const benchmark =
    pack.benchmark && typeof pack.benchmark === "object" ? (pack.benchmark as Record<string, unknown>) : null;

  return {
    ...pack,
    title: clip(pack.title, 160),
    location: clip(pack.location, 120),
    mustHaves: clipList(pack.mustHaves, 300),
    experienceSignals: clipList(pack.experienceSignals, 300),
    redFlags: clipList(pack.redFlags, 300),
    rubric: rubric
      ? {
          ...rubric,
          categories: Array.isArray(rubric.categories)
            ? rubric.categories.map((category) => {
                if (!category || typeof category !== "object") return category;
                const row = category as Record<string, unknown>;
                return {
                  ...row,
                  name: clip(row.name, 120),
                  whatGoodLooksLike: clip(row.whatGoodLooksLike, 400),
                };
              })
            : rubric.categories,
        }
      : pack.rubric,
    interviewScript: script
      ? {
          ...script,
          questions: clipList(script.questions, 400),
          rolePlay: clip(script.rolePlay, 800),
          payAvailabilityCheck: clip(script.payAvailabilityCheck, 400),
        }
      : pack.interviewScript,
    benchmark: benchmark
      ? {
          ...benchmark,
          currency: clip(benchmark.currency, 8),
          market: clip(benchmark.market, 120),
          commissionNotes: clip(benchmark.commissionNotes, 600),
          perks: clipList(benchmark.perks, 200),
          sources: clipList(benchmark.sources, 240),
        }
      : pack.benchmark,
  };
}

export async function persistRolePack(ownerId: string, pack: RolePackModel) {
  const slug = await uniqueSlug(pack.title);
  const workMode = pack.workMode as WorkMode;

  const role = await prisma.role.create({
    data: {
      ownerId,
      title: pack.title,
      workMode,
      location: pack.location,
      slug,
      status: "draft",
      idealProfile: {
        create: {
          mustHavesJson: pack.mustHaves,
          redFlagsJson: pack.redFlags,
          rubricJson: {
            ...pack.rubric,
            experienceSignals: pack.experienceSignals,
          },
          interviewScriptJson: pack.interviewScript,
          jdJson: {},
        },
      },
      compBenchmark: {
        create: {
          baseMin: pack.benchmark.baseMin,
          baseMax: pack.benchmark.baseMax,
          currency: pack.benchmark.currency,
          commissionNotes: pack.benchmark.commissionNotes,
          perksJson: pack.benchmark.perks,
          sourcesJson: pack.benchmark.sources,
          isEstimate: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actor: ownerId,
      action: "builder.role_pack",
      entity: role.id,
    },
  });

  return role;
}

export function presentRolePack(pack: RolePackModel, role?: { id: string; slug: string; status: string }) {
  return {
    role: role
      ? { id: role.id, slug: role.slug, status: role.status, title: pack.title }
      : { title: pack.title },
    rolePack: {
      title: pack.title,
      workMode: pack.workMode,
      location: pack.location,
      mustHaves: pack.mustHaves,
      experienceSignals: pack.experienceSignals,
      redFlags: pack.redFlags,
      rubric: pack.rubric,
      interviewScript: pack.interviewScript,
    },
    benchmark: {
      label: "AI estimate",
      isEstimate: true,
      currency: pack.benchmark.currency,
      market: pack.benchmark.market,
      workMode: pack.benchmark.workMode,
      baseMin: pack.benchmark.baseMin,
      baseMax: pack.benchmark.baseMax,
      commissionNotes: pack.benchmark.commissionNotes,
      perks: pack.benchmark.perks,
      sources: pack.benchmark.sources,
    },
  };
}

const listText = (minItems: number, maxItems: number, maxLen: number) => ({
  type: "array" as const,
  minItems,
  maxItems,
  items: { type: "string" as const, minLength: 6, maxLength: maxLen },
});

const jdBenchmarkSchema = z.object({
  market: z.string().min(2).max(120),
  workMode: z.enum(["remote", "hybrid", "onsite"]),
  currency: z.string().min(3).max(8),
  baseMin: z.number().int().min(0),
  baseMax: z.number().int().min(0),
  commissionNotes: z.string().min(8).max(280),
  perks: z.array(z.string().min(1).max(160)).min(1).max(5),
  sources: z.array(z.string().min(1).max(200)).min(1).max(5),
});

const rubricSchema = z.object({
  scale: z.literal(100),
  categories: z
    .array(
      z.object({
        name: z.string().min(2).max(60),
        weight: z.number().int().min(5).max(40),
        whatGoodLooksLike: z.string().min(8).max(240),
      }),
    )
    .min(4)
    .max(7),
  experienceSignals: z.array(z.string().min(6).max(200)).min(2).max(5),
});

export const jdRequestSchema = z.object({
  need: z.string().trim().min(12).max(500),
  location: z.string().trim().min(2).max(120),
  workMode: z.enum(["remote", "hybrid", "onsite"]),
  experienceYears: z.number().int().min(0).max(40),
  mustHaves: z.array(z.string().trim().min(8).max(240)).max(5).optional().default([]),
  redFlags: z.array(z.string().trim().min(8).max(240)).max(5).optional().default([]),
});

export const jdSchema = z.object({
  title: z.string().min(3).max(80),
  workMode: z.enum(["remote", "hybrid", "onsite"]),
  location: z.string().min(2).max(120),
  duties: z.array(z.string().min(8).max(240)).min(3).max(8),
  stack: z.array(z.string().min(1).max(80)).max(8),
  experience: z.string().min(8).max(240),
  mustHaves: z.array(z.string().min(8).max(240)).min(2).max(5),
  redFlags: z.array(z.string().min(8).max(240)).min(2).max(5),
  notesForReview: z.string().min(8).max(400),
  benchmark: jdBenchmarkSchema,
});

export type RoleJd = z.infer<typeof jdSchema>;

export const interviewPackSchema = z.object({
  questions: z
    .array(
      z.object({
        prompt: z.string().min(8).max(240),
        expectedAnswer: z.string().min(12).max(400),
      }),
    )
    .min(4)
    .max(10),
  rolePlay: z.string().min(20).max(800),
  payAvailabilityCheck: z.string().min(12).max(280),
  rubric: rubricSchema,
});

export type InterviewPack = z.infer<typeof interviewPackSchema>;

function clipJd(raw: unknown) {
  if (!raw || typeof raw !== "object") return raw;
  const jd = raw as Record<string, unknown>;
  const benchmark =
    jd.benchmark && typeof jd.benchmark === "object" ? (jd.benchmark as Record<string, unknown>) : null;
  return {
    ...jd,
    title: clip(jd.title, 80),
    location: clipWords(jd.location, 120),
    duties: clipList(jd.duties, 240),
    stack: clipList(jd.stack, 80),
    experience: clip(jd.experience, 240),
    mustHaves: clipList(jd.mustHaves, 240),
    redFlags: clipList(jd.redFlags, 240),
    notesForReview: clip(jd.notesForReview, 400),
    benchmark: benchmark
      ? {
          ...benchmark,
          market: clip(benchmark.market, 120),
          currency:
            typeof benchmark.currency === "string" && benchmark.currency.trim()
              ? clip(benchmark.currency, 8)
              : "PKR",
          commissionNotes: clip(benchmark.commissionNotes, 280),
          perks: clipList(benchmark.perks, 160),
          sources: clipList(benchmark.sources, 200),
        }
      : jd.benchmark,
  };
}

export async function buildRoleJd(input: z.infer<typeof jdRequestSchema>): Promise<RoleJd> {
  const raw = await completeJson<unknown>({
    name: "role_jd",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        title: { type: "string", minLength: 3, maxLength: 80 },
        workMode: { type: "string", enum: ["remote", "hybrid", "onsite"] },
        location: { type: "string", minLength: 2, maxLength: 120 },
        duties: listText(3, 8, 240),
        stack: {
          type: "array",
          minItems: 0,
          maxItems: 8,
          items: { type: "string", minLength: 1, maxLength: 80 },
        },
        experience: { type: "string", minLength: 8, maxLength: 240 },
        mustHaves: listText(2, 5, 240),
        redFlags: listText(2, 5, 240),
        notesForReview: { type: "string", minLength: 8, maxLength: 400 },
        benchmark: {
          type: "object",
          additionalProperties: false,
          properties: {
            market: { type: "string", minLength: 2, maxLength: 120 },
            workMode: { type: "string", enum: ["remote", "hybrid", "onsite"] },
            currency: { type: "string", minLength: 3, maxLength: 8 },
            baseMin: { type: "integer", minimum: 20000, maximum: 2000000 },
            baseMax: { type: "integer", minimum: 20000, maximum: 3000000 },
            commissionNotes: { type: "string", minLength: 8, maxLength: 280 },
            perks: listText(1, 5, 160),
            sources: listText(1, 5, 200),
          },
          required: [
            "market",
            "workMode",
            "currency",
            "baseMin",
            "baseMax",
            "commissionNotes",
            "perks",
            "sources",
          ],
        },
      },
      required: [
        "title",
        "workMode",
        "location",
        "duties",
        "stack",
        "experience",
        "mustHaves",
        "redFlags",
        "notesForReview",
        "benchmark",
      ],
    },
    instructions: [
      "Draft one hiring job description and pay estimate from what the manager needs.",
      "Use the manager location, work mode, and years of experience exactly. Do not change them.",
      "Include duties, stack or tools, experience, must-haves, and dealbreakers.",
      "Write must-haves from the role brief. Each must-have must be specific to this role, checkable in a screen, and matched to the years given.",
      "Do not use generic filler such as good communication or team player unless the brief itself requires that skill.",
      "If the manager already listed must-haves or dealbreakers, keep those points.",
      "Pay is always an estimate, never a verified market rate. sources should say AI estimate.",
      "Name the pay currency for this market: USD for the United States, PKR for Pakistan, and the local currency otherwise.",
      "Location must be a complete phrase, not cut off mid-sentence.",
      "Do not invent company names or confidential salary data.",
      "Do not mention LinkedIn automation, scraping, or unofficial tools.",
    ].join(" "),
    input: JSON.stringify(input),
  });

  const jd = jdSchema.parse(clipJd(raw));
  if (jd.benchmark.baseMax < jd.benchmark.baseMin) {
    const swap = jd.benchmark.baseMin;
    jd.benchmark.baseMin = jd.benchmark.baseMax;
    jd.benchmark.baseMax = swap;
  }
  jd.location = input.location;
  jd.workMode = input.workMode;
  jd.benchmark.workMode = input.workMode;
  jd.benchmark.market = jd.benchmark.market || input.location;
  if (!jd.experience.toLowerCase().includes(String(input.experienceYears))) {
    jd.experience = `${input.experienceYears} years. ${jd.experience}`.slice(0, 240);
  }
  jd.benchmark.currency = inferPayCurrency(jd.location, jd.benchmark.market, jd.benchmark.currency || "PKR");
  return jd;
}

export async function persistRoleJd(ownerId: string, need: string, jd: RoleJd, experienceYears?: number) {
  const slug = await uniqueSlug(jd.title);
  const workMode = jd.workMode as WorkMode;
  const role = await prisma.role.create({
    data: {
      ownerId,
      slug,
      title: jd.title,
      workMode,
      location: jd.location,
      status: "draft",
      idealProfile: {
        create: {
          mustHavesJson: jd.mustHaves,
          redFlagsJson: jd.redFlags,
          rubricJson: { scale: 100, categories: [], experienceSignals: [] },
          interviewScriptJson: { questions: [], rolePlay: "", payAvailabilityCheck: "" },
          jdJson: {
            need,
            duties: jd.duties,
            stack: jd.stack,
            experience: jd.experience,
            notesForReview: jd.notesForReview,
            market: jd.benchmark.market,
            experienceYears: experienceYears ?? null,
          },
        },
      },
      compBenchmark: {
        create: {
          baseMin: jd.benchmark.baseMin,
          baseMax: jd.benchmark.baseMax,
          currency: jd.benchmark.currency,
          commissionNotes: jd.benchmark.commissionNotes,
          perksJson: jd.benchmark.perks,
          sourcesJson: jd.benchmark.sources,
          isEstimate: true,
        },
      },
    },
    include: {
      idealProfile: true,
      compBenchmark: true,
    },
  });

  return role;
}

export async function buildInterviewPack(input: {
  title: string;
  workMode: string;
  location: string;
  duties: string[];
  stack: string[];
  experience: string;
  mustHaves: string[];
  redFlags: string[];
  baseMin: number;
  baseMax: number;
  currency: string;
  commissionNotes: string;
  interviewMinutes?: number;
}): Promise<InterviewPack> {
  const range = packQuestionRange(input.interviewMinutes ?? 15);
  const raw = await completeJson<unknown>({
    name: "interview_pack",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        questions: {
          type: "array",
          minItems: range.min,
          maxItems: range.max,
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              prompt: { type: "string", minLength: 8, maxLength: 240 },
              expectedAnswer: { type: "string", minLength: 12, maxLength: 400 },
            },
            required: ["prompt", "expectedAnswer"],
          },
        },
        rolePlay: { type: "string", minLength: 20, maxLength: 800 },
        payAvailabilityCheck: { type: "string", minLength: 12, maxLength: 280 },
        rubric: {
          type: "object",
          additionalProperties: false,
          properties: {
            scale: { type: "integer", enum: [100] },
            categories: {
              type: "array",
              minItems: 4,
              maxItems: 7,
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  name: { type: "string", minLength: 2, maxLength: 60 },
                  weight: { type: "integer", minimum: 5, maximum: 40 },
                  whatGoodLooksLike: { type: "string", minLength: 8, maxLength: 240 },
                },
                required: ["name", "weight", "whatGoodLooksLike"],
              },
            },
            experienceSignals: listText(2, 5, 200),
          },
          required: ["scale", "categories", "experienceSignals"],
        },
      },
      required: ["questions", "rolePlay", "payAvailabilityCheck", "rubric"],
    },
    instructions: [
      "Build the interview questions, expected answers, and scoring for this one saved JD.",
      "Each question needs a spoken prompt and the answer that should pass.",
      "Write brief, plain questions a candidate can understand on a first listen.",
      "Use correct grammar. Add a short everyday example when it helps, such as a client, a deal, or a week of work.",
      "Scoring categories must add to 100.",
      "Do not reuse another role's questions or rubric.",
      "Do not ask about pay, salary, compensation, perks, or a pay range.",
      "The availability check must ask notice period and hours. Do not mention pay, salary, perks, or a pay range.",
      `This call lasts ${normalizeInterviewMinutes(input.interviewMinutes)} minutes. Write ${range.min} to ${range.max} spoken questions that fit that length.`,
    ].join(" "),
    input: JSON.stringify(input),
  });

  const pack = interviewPackSchema.parse(clipInterviewPack(raw));
  pack.questions = pack.questions.slice(0, range.max);
  pack.rubric.categories = normalizeRubricWeights(pack.rubric.categories);
  pack.payAvailabilityCheck = spokenPayCheck(input);
  return pack;
}

function clipInterviewPack(raw: unknown) {
  if (!raw || typeof raw !== "object") return raw;
  const pack = raw as Record<string, unknown>;
  const rubric = pack.rubric && typeof pack.rubric === "object" ? (pack.rubric as Record<string, unknown>) : null;
  return {
    ...pack,
    questions: Array.isArray(pack.questions)
      ? pack.questions.map((item) => {
          if (!item || typeof item !== "object") return item;
          const row = item as Record<string, unknown>;
          const prompt = clip(row.prompt, 240);
          return {
            prompt: sanitizeInterviewPrompt(typeof prompt === "string" ? prompt : ""),
            expectedAnswer: clip(row.expectedAnswer, 400),
          };
        })
      : pack.questions,
    rolePlay: clip(pack.rolePlay, 800),
    payAvailabilityCheck: clip(pack.payAvailabilityCheck, 280),
    rubric: rubric
      ? {
          ...rubric,
          categories: Array.isArray(rubric.categories)
            ? rubric.categories.map((item) => {
                if (!item || typeof item !== "object") return item;
                const row = item as Record<string, unknown>;
                return {
                  ...row,
                  name: clip(row.name, 60),
                  whatGoodLooksLike: clip(row.whatGoodLooksLike, 240),
                };
              })
            : rubric.categories,
          experienceSignals: clipList(rubric.experienceSignals, 200),
        }
      : pack.rubric,
  };
}

function normalizeRubricWeights(categories: InterviewPack["rubric"]["categories"]) {
  const sum = categories.reduce((total, item) => total + item.weight, 0) || 1;
  const scaled = categories.map((item) => Math.min(40, Math.max(5, Math.round((item.weight / sum) * 100))));
  let next = scaled.reduce((total, weight) => total + weight, 0);
  let index = 0;
  while (next !== 100 && index < 80) {
    const slot = index % scaled.length;
    if (next > 100 && scaled[slot] > 5) {
      scaled[slot] -= 1;
      next -= 1;
    }
    if (next < 100 && scaled[slot] < 40) {
      scaled[slot] += 1;
      next += 1;
    }
    index += 1;
  }
  return categories.map((item, slot) => ({ ...item, weight: scaled[slot] }));
}

export async function persistInterviewPack(roleId: string, pack: InterviewPack) {
  return prisma.idealProfile.update({
    where: { roleId },
    data: {
      rubricJson: pack.rubric,
      interviewScriptJson: {
        questions: sanitizeInterviewQuestions(pack.questions),
        rolePlay: pack.rolePlay,
        payAvailabilityCheck: pack.payAvailabilityCheck,
      },
    },
  });
}

export async function refreshExpectedAnswers(input: {
  title: string;
  duties: string[];
  mustHaves: string[];
  questions: { prompt: string; expectedAnswer: string }[];
}) {
  let answers = await expectedAnswerPass(input);
  if (answers.some((answer) => !usableExpectedAnswer(answer))) {
    answers = await expectedAnswerPass(input);
  }
  const next = input.questions.map((item, index) => ({
    prompt: item.prompt,
    expectedAnswer: cleanExpectedAnswer(answers[index] ?? "", item.expectedAnswer),
  }));
  if (next.some((item) => !usableExpectedAnswer(item.expectedAnswer))) {
    throw new Error("Expected answers were incomplete");
  }
  return next;
}

async function expectedAnswerPass(input: {
  title: string;
  duties: string[];
  mustHaves: string[];
  questions: { prompt: string; expectedAnswer: string }[];
}) {
  const raw = await completeJson<{ answers: string[] }>({
    name: "expected_answers",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["answers"],
      properties: {
        answers: {
          type: "array",
          minItems: input.questions.length,
          maxItems: input.questions.length,
          items: { type: "string", minLength: 12, maxLength: 400 },
        },
      },
    },
    instructions: [
      "Write the expected passing answer for each interview question, in the same order.",
      "Return plain sentences only. Do not return JSON, markdown, braces, or schema notes.",
      "Use only this saved JD. Do not mention pay, salary, compensation, perks, or a pay range.",
      "Each answer should say what a strong candidate would cover.",
    ].join(" "),
    input: JSON.stringify(input),
  });
  const answers = Array.isArray(raw.answers) ? raw.answers : [];
  return input.questions.map((_, index) => String(answers[index] ?? "").trim().slice(0, 400));
}

function usableExpectedAnswer(value: string) {
  const text = value.trim();
  if (text.length < 24 || text.length > 400) return false;
  if (/[{}\[\]`]/.test(text)) return false;
  if (/oops|ensure json|json schema|final only schema|as an ai/i.test(text)) return false;
  return /[a-z]{3,}/i.test(text);
}

function cleanExpectedAnswer(candidate: string, fallback: string) {
  const next = candidate.trim().slice(0, 400);
  if (usableExpectedAnswer(next)) return next;
  const previous = fallback.trim().slice(0, 400);
  return usableExpectedAnswer(previous) ? previous : next;
}
