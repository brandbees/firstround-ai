import { createHmac, timingSafeEqual } from "crypto";

export const SIGNATURE_HEADER = "unipile-signature";
export const MAX_SIGNATURE_AGE_SECONDS = 300;

type ParsedHeader = { timestamp: string; signature: string };

/**
 * Unipile sends `t=<unix seconds>,v0=<hex hmac>`. Parsing is deliberately
 * forgiving about whitespace and unknown keys, strict about the two we need.
 */
export function parseSignatureHeader(header: string | null): ParsedHeader | null {
  if (!header) return null;
  const parts: Record<string, string> = {};
  for (const chunk of header.split(",")) {
    const index = chunk.indexOf("=");
    if (index <= 0) continue;
    const key = chunk.slice(0, index).trim();
    const value = chunk.slice(index + 1).trim();
    if (key && value) parts[key] = value;
  }
  const timestamp = parts.t;
  const signature = parts.v0;
  if (!timestamp || !signature) return null;
  return { timestamp, signature };
}

/** HMAC-SHA256(secret, "<timestamp>.<raw body>") — computed on the exact bytes. */
export function computeSignature(secret: string, timestamp: string, rawBody: Buffer) {
  return createHmac("sha256", secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`, "utf8"), rawBody]))
    .digest("hex");
}

export type SignatureResult =
  | { ok: true; reason: null }
  | { ok: false; reason: "missing_secret" | "malformed_header" | "bad_signature" | "stale_timestamp" };

export function verifySignature(input: {
  rawBody: Buffer;
  header: string | null;
  secret: string | null;
  nowSeconds?: number;
}): SignatureResult {
  if (!input.secret) return { ok: false, reason: "missing_secret" };

  const parsed = parseSignatureHeader(input.header);
  if (!parsed) return { ok: false, reason: "malformed_header" };

  const expected = computeSignature(input.secret, parsed.timestamp, input.rawBody);
  const received = Buffer.from(parsed.signature, "utf8");
  const computed = Buffer.from(expected, "utf8");
  if (received.length !== computed.length || !timingSafeEqual(received, computed)) {
    return { ok: false, reason: "bad_signature" };
  }

  const timestamp = Number(parsed.timestamp);
  if (!Number.isFinite(timestamp)) return { ok: false, reason: "malformed_header" };
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > MAX_SIGNATURE_AGE_SECONDS) {
    return { ok: false, reason: "stale_timestamp" };
  }

  return { ok: true, reason: null };
}
