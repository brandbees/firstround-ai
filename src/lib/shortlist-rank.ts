export type ShortlistRow = {
  sessionId: string;
  name: string;
  email: string;
  linkedinUrl: string | null;
  status: string;
  durationSec: number | null;
  endedAt: string | null;
  totalScore: number | null;
  redFlags: string[];
  summary: string;
  quote: string;
  hasAudio: boolean;
  highlightStartSec: number;
  highlightEndSec: number;
  outcome: string;
  managerRank: number | null;
  managerNote: string;
};

export function compareHiringRank(left: ShortlistRow, right: ShortlistRow) {
  const leftRank = left.managerRank ?? Number.POSITIVE_INFINITY;
  const rightRank = right.managerRank ?? Number.POSITIVE_INFINITY;
  if (leftRank !== rightRank) return leftRank - rightRank;
  const leftScore = left.totalScore ?? -1;
  const rightScore = right.totalScore ?? -1;
  if (rightScore !== leftScore) return rightScore - leftScore;
  return left.name.localeCompare(right.name);
}
