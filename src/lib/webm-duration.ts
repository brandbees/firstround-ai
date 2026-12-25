import fixWebmDuration from "fix-webm-duration";

export function withWebmDuration(blob: Blob, durationMs: number) {
  if (!blob.type.includes("webm") || durationMs <= 0) return Promise.resolve(blob);
  return fixWebmDuration(blob, durationMs, { logger: false });
}
