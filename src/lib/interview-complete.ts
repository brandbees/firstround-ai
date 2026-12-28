import { candidateSpoke } from "@/lib/score";

export function sessionIsFinished(status: string) {
  return status === "completed" || status === "expired";
}

export function sessionIsRankable(session: { status: string; transcriptJson?: unknown }) {
  return sessionIsFinished(session.status) && candidateSpoke(session.transcriptJson);
}

export function sessionOutcomeLabel(session: {
  status: string;
  transcriptJson?: unknown;
  audioUrl?: string | null;
  score?: { totalScore: number | null } | null;
}) {
  if (session.status === "aborted") return "Could not connect";
  if (session.status === "in_progress") return "In progress";
  if (!sessionIsFinished(session.status)) return session.status;
  if (!candidateSpoke(session.transcriptJson)) return "Incomplete";
  if (!session.audioUrl) return "Recording missing";
  if (session.score?.totalScore == null) return "Scoring pending";
  if (session.status === "expired") return "Time ended";
  return "Completed";
}

export function flagKind(flag: string): "call" | "candidate" {
  const text = flag.toLowerCase();
  if (
    /no candidate speech|transcript|recording|cut off|audio|connection|technical|could not|timeout|thin or cut/.test(
      text,
    )
  ) {
    return "call";
  }
  return "candidate";
}

export function cvIdentityMismatch(email: string, parsed: unknown) {
  if (!parsed || typeof parsed !== "object") return false;
  const emails = (parsed as { emails?: unknown }).emails;
  if (!Array.isArray(emails)) return false;
  const found = emails.filter((item): item is string => typeof item === "string" && item.includes("@"));
  if (found.length === 0) return false;
  const target = email.trim().toLowerCase();
  return !found.some((item) => item.trim().toLowerCase() === target);
}

function normalizedName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cvNameMismatch(name: string, parsed: unknown) {
  if (!parsed || typeof parsed !== "object") return false;
  const guess = (parsed as { nameGuess?: unknown }).nameGuess;
  if (typeof guess !== "string") return false;
  const left = normalizedName(name);
  const right = normalizedName(guess);
  if (left.length < 3 || right.length < 3) return false;
  return !left.includes(right) && !right.includes(left);
}
