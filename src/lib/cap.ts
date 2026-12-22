const DEFAULT_CAP_SECONDS = 420;
const MIN_CAP_SECONDS = 30;
const MAX_CAP_SECONDS = 420;

export function interviewCapSeconds() {
  const raw = Number(process.env.INTERVIEW_CAP_SECONDS);
  if (!Number.isFinite(raw)) return DEFAULT_CAP_SECONDS;
  return Math.min(MAX_CAP_SECONDS, Math.max(MIN_CAP_SECONDS, Math.round(raw)));
}
