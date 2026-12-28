export function usageHasSpend(usage: {
  inputTokens?: number;
  outputTokens?: number;
  transcriptionSeconds?: number;
  inputAudioTokens?: number;
  outputAudioTokens?: number;
} | null | undefined) {
  if (!usage) return false;
  return (
    (usage.inputTokens ?? 0) > 0 ||
    (usage.outputTokens ?? 0) > 0 ||
    (usage.transcriptionSeconds ?? 0) > 0 ||
    (usage.inputAudioTokens ?? 0) > 0 ||
    (usage.outputAudioTokens ?? 0) > 0
  );
}

export function listedCallCost(cost: { costUsd: unknown } | null | undefined) {
  return cost ? Number(cost.costUsd) : null;
}

export function listedScoreCost(input: {
  cost: { costUsd: unknown } | null | undefined;
  score: { apiCostUsd: unknown } | null | undefined;
  scoringCostUsd?: number | null;
}) {
  const call = listedCallCost(input.cost);
  if (call == null) return null;
  if (input.scoringCostUsd != null) return Number((call + input.scoringCostUsd).toFixed(6));
  if (input.score?.apiCostUsd != null) {
    const total = Number(input.score.apiCostUsd);
    return total > 0 ? total : call;
  }
  return call;
}
