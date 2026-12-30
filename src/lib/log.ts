type Level = "info" | "warn" | "error";

const SECRET_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /(?:key|token|secret|password)=[A-Za-z0-9._-]+/gi,
];

/** Strips anything that looks like a credential before a value reaches the logs. */
export function redact(value: string) {
  return SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, "[redacted]"), value);
}

/**
 * Structured, single-line JSON logging. Callers pass event names and small
 * identifiers only — never profile data, message bodies or request payloads.
 */
export function logEvent(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      safe[key] = redact(value).slice(0, 300);
    } else if (typeof value === "number" || typeof value === "boolean") {
      safe[key] = value;
    }
  }
  const line = JSON.stringify({ at: new Date().toISOString(), level, event, ...safe });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
