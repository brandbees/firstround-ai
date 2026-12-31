import { completeJsonWithUsage } from "@/lib/openai-json";

export type FitEvidence = { claim: string; source: string };

export type FitResult = {
  totalScore: number;
  summary: string;
  evidence: FitEvidence[];
  redFlags: string[];
};

const FIT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["totalScore", "summary", "evidence", "redFlags"],
  properties: {
    totalScore: { type: "integer", minimum: 0, maximum: 100 },
    summary: { type: "string" },
    evidence: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["claim", "source"],
        properties: {
          claim: { type: "string" },
          source: { type: "string" },
        },
      },
    },
    redFlags: { type: "array", items: { type: "string" } },
  },
};

export function sanitizeFit(input: Partial<FitResult>): FitResult {
  const rawScore = Number(input.totalScore);
  const totalScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;
  const evidence = (Array.isArray(input.evidence) ? input.evidence : [])
    .slice(0, 6)
    .map((item) => ({
      claim: String(item?.claim ?? "").trim().slice(0, 200),
      source: String(item?.source ?? "").trim().slice(0, 200),
    }))
    .filter((item) => item.claim.length > 0);
  const redFlags = (Array.isArray(input.redFlags) ? input.redFlags : [])
    .slice(0, 6)
    .map((flag) => String(flag).trim().slice(0, 200))
    .filter((flag) => flag.length > 0);

  return {
    totalScore,
    summary: String(input.summary ?? "").trim().slice(0, 600),
    evidence,
    redFlags,
  };
}

/** Scores one sourced profile against the role's must-haves and red flags. */
export async function scoreSourcedProfile(input: {
  roleTitle: string;
  location: string;
  workMode: string;
  mustHaves: string[];
  redFlags: string[];
  profileSummary: string;
}) {
  const { data, usage, model } = await completeJsonWithUsage<Partial<FitResult>>({
    name: "sourced_fit",
    schema: FIT_SCHEMA,
    instructions: [
      "You score a LinkedIn profile against a role's must-haves and red flags.",
      "Use only the facts in the provided profile; never invent experience, companies or numbers.",
      "Every evidence item must pair a short claim with the field or quote it came from.",
      "Only raise a red flag when the profile clearly shows it; do not speculate.",
      "totalScore is 0-100 where 100 means every must-have is evidenced.",
    ].join(" "),
    input: JSON.stringify({
      role: { title: input.roleTitle, location: input.location, workMode: input.workMode },
      mustHaves: input.mustHaves,
      redFlags: input.redFlags,
      profile: input.profileSummary,
    }),
  });

  return { result: sanitizeFit(data), usage, model };
}
