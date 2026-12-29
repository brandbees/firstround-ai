export const INTERVIEW_MINUTE_OPTIONS = [7, 15, 30] as const;
export type InterviewMinutes = (typeof INTERVIEW_MINUTE_OPTIONS)[number];

export const DEFAULT_INTERVIEW_MINUTES: InterviewMinutes = 15;
export const QUESTION_SAFETY_MAX = 20;

export function normalizeInterviewMinutes(value: unknown): InterviewMinutes {
  const minutes = Number(value);
  if (minutes === 7 || minutes === 15 || minutes === 30) return minutes;
  return DEFAULT_INTERVIEW_MINUTES;
}

export function questionFit(minutes: number) {
  const value = normalizeInterviewMinutes(minutes);
  if (value === 7) return { recommended: 5, likelyFit: 6 };
  if (value === 30) return { recommended: 10, likelyFit: 12 };
  return { recommended: 7, likelyFit: 8 };
}

export function packQuestionRange(minutes: number) {
  const value = normalizeInterviewMinutes(minutes);
  if (value === 7) return { min: 4, max: 5 };
  if (value === 30) return { min: 8, max: 10 };
  return { min: 6, max: 7 };
}

export function fitWarning(questionCount: number, minutes: number) {
  const fit = questionFit(minutes);
  if (questionCount <= fit.likelyFit) return "";
  return `${questionCount} added. This ${normalizeInterviewMinutes(minutes)} minute call usually fits about ${fit.likelyFit}. Later questions may be skipped when time ends.`;
}
