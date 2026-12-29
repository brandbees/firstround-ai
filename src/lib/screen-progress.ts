import { questionCoverage } from "@/lib/question-coverage";

type TranscriptLine = { role?: string; text?: string };

export const SCREEN_COMPLETE_LINE = "This first-round screen is complete";

function interviewerText(transcript: unknown) {
  if (!Array.isArray(transcript)) return "";
  return (transcript as TranscriptLine[])
    .filter((line) => line.role === "interviewer")
    .map((line) => String(line.text ?? "").toLowerCase())
    .join(" ");
}

function distinctive(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word.length > 4)
    .slice(0, 8);
}

export function availabilityWasAsked(transcript: unknown) {
  const spoken = interviewerText(transcript);
  return /notice period|weekly hours|how many hours|when can you start|able to work/.test(spoken);
}

export function scenarioWasAsked(rolePlay: string, transcript: unknown) {
  const prompt = rolePlay.trim();
  if (!prompt) return true;
  const spoken = interviewerText(transcript);
  if (!spoken) return false;
  if (/\bscenario\b|\bimagine\b|\brole play\b|\brole-play\b/.test(spoken)) return true;
  const words = distinctive(prompt);
  if (words.length < 3) return spoken.includes(prompt.toLowerCase().slice(0, 24));
  const hits = words.filter((word) => spoken.includes(word)).length;
  return hits >= 3;
}

export function screenIsComplete(input: {
  questions: string[];
  rolePlay?: string;
  transcript: unknown;
}) {
  const coverage = questionCoverage(input.questions, input.transcript);
  if (coverage.plannedCount > 0 && coverage.skipped.length > 0) return false;
  if (!scenarioWasAsked(input.rolePlay ?? "", input.transcript)) return false;
  if (!availabilityWasAsked(input.transcript)) return false;
  return true;
}

export function interviewerClosedScreen(transcript: unknown) {
  return interviewerText(transcript).includes(SCREEN_COMPLETE_LINE.toLowerCase());
}
