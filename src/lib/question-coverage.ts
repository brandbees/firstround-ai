type TranscriptLine = { role?: string; text?: string };

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function interviewerText(transcript: unknown) {
  if (!Array.isArray(transcript)) return "";
  return (transcript as TranscriptLine[])
    .filter((line) => line.role === "interviewer")
    .map((line) => normalize(String(line.text ?? "")))
    .filter(Boolean)
    .join(" ");
}

function questionWasAsked(prompt: string, spoken: string) {
  const question = normalize(prompt);
  if (!question || !spoken) return false;
  const needle = question.slice(0, Math.min(48, question.length));
  if (needle.length >= 12 && spoken.includes(needle)) return true;
  const words = question.split(" ").filter((word) => word.length > 3);
  if (words.length < 3) return spoken.includes(question);
  const hits = words.filter((word) => spoken.includes(word)).length;
  return hits / words.length >= 0.6;
}

export function questionCoverage(prompts: string[], transcript: unknown) {
  const spoken = interviewerText(transcript);
  const asked: string[] = [];
  const skipped: string[] = [];
  for (const prompt of prompts.map((item) => item.trim()).filter(Boolean)) {
    if (questionWasAsked(prompt, spoken)) asked.push(prompt);
    else skipped.push(prompt);
  }
  return {
    asked,
    skipped,
    askedCount: asked.length,
    plannedCount: asked.length + skipped.length,
  };
}
