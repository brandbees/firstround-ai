import { sanitizeInterviewPrompt } from "@/lib/interview-script";

export function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export type InterviewQuestion = {
  prompt: string;
  expectedAnswer: string;
};

export function interviewQuestionsFrom(value: unknown): InterviewQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string" && item.trim()) {
      const prompt = sanitizeInterviewPrompt(item);
      return prompt ? [{ prompt, expectedAnswer: "" }] : [];
    }
    const row = asRecord(item);
    const prompt = typeof row.prompt === "string" ? sanitizeInterviewPrompt(row.prompt) : "";
    if (!prompt) return [];
    return [
      {
        prompt,
        expectedAnswer: typeof row.expectedAnswer === "string" ? row.expectedAnswer : "",
      },
    ];
  });
}

export function interviewScriptFrom(value: unknown) {
  const row = asRecord(value);
  const questions = interviewQuestionsFrom(row.questions);
  return {
    questions: questions.map((item) => item.prompt),
    items: questions,
    rolePlay: typeof row.rolePlay === "string" ? row.rolePlay : "",
    payAvailabilityCheck: typeof row.payAvailabilityCheck === "string" ? row.payAvailabilityCheck : "",
  };
}

export function experienceSignalsFrom(rubricJson: unknown) {
  return asStringList(asRecord(rubricJson).experienceSignals);
}

export function jdFrom(value: unknown) {
  const row = asRecord(value);
  return {
    need: typeof row.need === "string" ? row.need : "",
    duties: asStringList(row.duties),
    stack: asStringList(row.stack),
    experience: typeof row.experience === "string" ? row.experience : "",
    notesForReview: typeof row.notesForReview === "string" ? row.notesForReview : "",
    market: typeof row.market === "string" ? row.market : "",
  };
}

export type RubricCategory = {
  name: string;
  weight: number;
  whatGoodLooksLike: string;
};

export function rubricCategoriesFrom(rubricJson: unknown): RubricCategory[] {
  const categories = asRecord(rubricJson).categories;
  if (!Array.isArray(categories)) return [];
  return categories.flatMap((item) => {
    const row = asRecord(item);
    const name = typeof row.name === "string" ? row.name : "";
    if (!name) return [];
    return [
      {
        name,
        weight: typeof row.weight === "number" ? row.weight : 0,
        whatGoodLooksLike: typeof row.whatGoodLooksLike === "string" ? row.whatGoodLooksLike : "",
      },
    ];
  });
}

export function hasInterviewPack(scriptJson: unknown, rubricJson: unknown) {
  return interviewQuestionsFrom(asRecord(scriptJson).questions).length > 0 && rubricCategoriesFrom(rubricJson).length > 0;
}
