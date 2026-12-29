type TranscriptLine = { role?: string; text?: string };

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "been",
  "could",
  "customer",
  "does",
  "from",
  "have",
  "here",
  "into",
  "just",
  "like",
  "make",
  "more",
  "much",
  "only",
  "other",
  "should",
  "some",
  "sure",
  "than",
  "that",
  "their",
  "them",
  "then",
  "they",
  "this",
  "what",
  "when",
  "which",
  "with",
  "would",
  "your",
]);

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function interviewerLines(transcript: unknown) {
  if (!Array.isArray(transcript)) return [];
  return (transcript as TranscriptLine[])
    .filter((line) => line.role === "interviewer")
    .map((line) => normalize(String(line.text ?? "")))
    .filter(Boolean);
}

function distinctiveWords(question: string) {
  return [...new Set(question.split(" ").filter((word) => word.length > 3 && !STOP_WORDS.has(word)))];
}

function lineAskedQuestion(prompt: string, line: string) {
  const question = normalize(prompt);
  if (!question || !line) return false;
  const needle = question.slice(0, Math.min(48, question.length));
  if (needle.length >= 12 && line.includes(needle)) return true;

  const distinctive = distinctiveWords(question);
  if (distinctive.length < 3) return line.includes(question);
  const hits = distinctive.filter((word) => line.includes(word)).length;
  return hits >= 3 && hits / distinctive.length >= 0.55;
}

function questionWasAsked(prompt: string, lines: string[]) {
  return lines.some((line) => lineAskedQuestion(prompt, line));
}

export function questionCoverage(prompts: string[], transcript: unknown) {
  const lines = interviewerLines(transcript);
  const asked: string[] = [];
  const skipped: string[] = [];
  for (const prompt of prompts.map((item) => item.trim()).filter(Boolean)) {
    if (questionWasAsked(prompt, lines)) asked.push(prompt);
    else skipped.push(prompt);
  }
  return {
    asked,
    skipped,
    askedCount: asked.length,
    plannedCount: asked.length + skipped.length,
  };
}
