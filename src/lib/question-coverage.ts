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
  "tell",
  "time",
  "first",
  "give",
  "want",
  "work",
  "worked",
  "issue",
  "issues",
  "find",
  "look",
  "keep",
  "help",
  "need",
]);

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function roleLines(transcript: unknown, role: "interviewer" | "candidate") {
  if (!Array.isArray(transcript)) return [];
  return (transcript as TranscriptLine[])
    .filter((line) => line.role === role)
    .map((line) => normalize(String(line.text ?? "")))
    .filter(Boolean);
}

function distinctiveWords(question: string) {
  return [...new Set(question.split(" ").filter((word) => word.length > 3 && !STOP_WORDS.has(word)))];
}

function hasWord(line: string, word: string) {
  if (line.includes(word)) return true;
  return word.length >= 6 && line.includes(word.slice(0, 6));
}

function wordHits(line: string, words: string[]) {
  return words.filter((word) => hasWord(line, word)).length;
}

function lineAskedQuestion(prompt: string, line: string) {
  const question = normalize(prompt);
  if (!question || !line) return false;
  const needle = question.slice(0, Math.min(48, question.length));
  if (needle.length >= 12 && line.includes(needle)) return true;

  const distinctive = distinctiveWords(question);
  if (distinctive.length < 3) return line.includes(question);
  const hits = wordHits(line, distinctive);
  return hits >= 2 && hits / distinctive.length >= 0.4;
}

function questionWasAsked(prompt: string, lines: string[]) {
  if (lines.some((line) => lineAskedQuestion(prompt, line))) return true;
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (lineAskedQuestion(prompt, `${lines[index]} ${lines[index + 1]}`)) return true;
  }
  return false;
}

function questionWasAnswered(prompt: string, lines: string[]) {
  const distinctive = distinctiveWords(normalize(prompt));
  if (distinctive.length < 3) return false;
  return lines.some((line) => {
    const hits = wordHits(line, distinctive);
    return hits >= 3 && hits / distinctive.length >= 0.4;
  });
}

export function questionCoverage(prompts: string[], transcript: unknown) {
  const askedLines = roleLines(transcript, "interviewer");
  const answeredLines = roleLines(transcript, "candidate");
  const asked: string[] = [];
  const skipped: string[] = [];
  for (const prompt of prompts.map((item) => item.trim()).filter(Boolean)) {
    if (questionWasAsked(prompt, askedLines) || questionWasAnswered(prompt, answeredLines)) asked.push(prompt);
    else skipped.push(prompt);
  }
  return {
    asked,
    skipped,
    askedCount: asked.length,
    plannedCount: asked.length + skipped.length,
  };
}
