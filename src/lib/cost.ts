const MINI_RATES = {
  audioIn: 10,
  audioCached: 0.3,
  audioOut: 20,
  textIn: 0.6,
  textCached: 0.06,
  textOut: 2.4,
};

const FULL_RATES = {
  audioIn: 32,
  audioCached: 0.4,
  audioOut: 64,
  textIn: 4,
  textCached: 0.4,
  textOut: 24,
};

export type UsageTotals = {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  inputAudioTokens: number;
  inputTextTokens: number;
  cachedAudioTokens: number;
  cachedTextTokens: number;
  outputAudioTokens: number;
  outputTextTokens: number;
  transcriptionSeconds: number;
};

export const emptyUsage = (): UsageTotals => ({
  inputTokens: 0,
  outputTokens: 0,
  cachedTokens: 0,
  inputAudioTokens: 0,
  inputTextTokens: 0,
  cachedAudioTokens: 0,
  cachedTextTokens: 0,
  outputAudioTokens: 0,
  outputTextTokens: 0,
  transcriptionSeconds: 0,
});

function ratesFor(model: string) {
  return model.includes("mini") ? MINI_RATES : FULL_RATES;
}

export function addUsage(total: UsageTotals, usage: unknown): UsageTotals {
  if (!usage || typeof usage !== "object") return total;
  const u = usage as Record<string, unknown>;
  const input = (u.input_token_details ?? {}) as Record<string, unknown>;
  const cached = (input.cached_tokens_details ?? {}) as Record<string, unknown>;
  const output = (u.output_token_details ?? {}) as Record<string, unknown>;

  const n = (value: unknown) => (typeof value === "number" ? value : 0);

  return {
    inputTokens: total.inputTokens + n(u.input_tokens),
    outputTokens: total.outputTokens + n(u.output_tokens),
    cachedTokens: total.cachedTokens + n(input.cached_tokens),
    inputAudioTokens: total.inputAudioTokens + n(input.audio_tokens),
    inputTextTokens: total.inputTextTokens + n(input.text_tokens),
    cachedAudioTokens: total.cachedAudioTokens + n(cached.audio_tokens),
    cachedTextTokens: total.cachedTextTokens + n(cached.text_tokens),
    outputAudioTokens: total.outputAudioTokens + n(output.audio_tokens),
    outputTextTokens: total.outputTextTokens + n(output.text_tokens),
    transcriptionSeconds: total.transcriptionSeconds,
  };
}

export function costUsd(model: string, usage: UsageTotals): number {
  const rates = ratesFor(model);
  const uncachedAudio = Math.max(usage.inputAudioTokens - usage.cachedAudioTokens, 0);
  const uncachedText = Math.max(usage.inputTextTokens - usage.cachedTextTokens, 0);
  const cachedAudio = usage.cachedAudioTokens || (usage.cachedTextTokens ? 0 : usage.cachedTokens);
  const cachedText = usage.cachedTextTokens;

  const realtime =
    (uncachedAudio * rates.audioIn +
      cachedAudio * rates.audioCached +
      uncachedText * rates.textIn +
      cachedText * rates.textCached +
      usage.outputAudioTokens * rates.audioOut +
      usage.outputTextTokens * rates.textOut) /
    1_000_000;

  const transcription = (usage.transcriptionSeconds / 60) * 0.017;
  return Number((realtime + transcription).toFixed(6));
}

const LUNA_RATES = {
  input: 0.1,
  cached: 0.01,
  output: 0.5,
};

export function chatCostUsd(usage: {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}): number {
  const cached = Math.min(Math.max(usage.cachedTokens, 0), Math.max(usage.inputTokens, 0));
  const uncached = Math.max(usage.inputTokens - cached, 0);
  const usd =
    (uncached * LUNA_RATES.input + cached * LUNA_RATES.cached + usage.outputTokens * LUNA_RATES.output) /
    1_000_000;
  return Number(usd.toFixed(6));
}
