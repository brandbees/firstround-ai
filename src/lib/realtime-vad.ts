export const REALTIME_TURN_DETECTION = {
  type: "semantic_vad",
  eagerness: "low",
  create_response: true,
  interrupt_response: false,
} as const;

export const REALTIME_TURN_DETECTION_FALLBACK = {
  type: "server_vad",
  threshold: 0.65,
  prefix_padding_ms: 400,
  silence_duration_ms: 1400,
  create_response: true,
  interrupt_response: false,
} as const;
