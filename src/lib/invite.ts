import { createHmac, randomBytes, timingSafeEqual } from "crypto";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type InviteCandidate = {
  id: string;
  inviteNonce: string | null;
  inviteExpiresAt: Date | null;
  role: { slug: string };
};

function secret() {
  const value = process.env.AUTH_SECRET?.trim();
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newInviteNonce() {
  return randomBytes(16).toString("hex");
}

export function inviteExpiry(from = new Date()) {
  return new Date(from.getTime() + INVITE_TTL_MS);
}

export function inviteIsActive(candidate: {
  inviteNonce: string | null;
  inviteExpiresAt: Date | null;
}) {
  return Boolean(
    candidate.inviteNonce &&
      candidate.inviteExpiresAt &&
      candidate.inviteExpiresAt.getTime() > Date.now(),
  );
}

export function encodeInviteToken(candidate: InviteCandidate) {
  if (!candidate.inviteNonce) return null;
  const payload = `${candidate.id}.${candidate.inviteNonce}`;
  return `${payload}.${sign(`${payload}.${candidate.role.slug}`)}`;
}

export function decodeInviteToken(token: string | undefined, slug: string) {
  const value = token?.trim() ?? "";
  if (!value) return null;
  const lastDot = value.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = value.slice(0, lastDot);
  const sig = value.slice(lastDot + 1);
  const split = payload.indexOf(".");
  if (split <= 0) return null;
  const candidateId = payload.slice(0, split);
  const nonce = payload.slice(split + 1);
  if (!candidateId || !nonce) return null;
  if (!safeEqual(sig, sign(`${payload}.${slug}`))) return null;
  return { candidateId, nonce };
}

export function inviteUrl(slug: string, token: string) {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/apply/${slug}?t=${encodeURIComponent(token)}`;
}

export function invitePath(slug: string, token?: string | null) {
  if (!token) return `/apply/${slug}`;
  return `/apply/${slug}?t=${encodeURIComponent(token)}`;
}

export function inviteLivePath(slug: string, token?: string | null) {
  if (!token) return `/apply/${slug}/live`;
  return `/apply/${slug}/live?t=${encodeURIComponent(token)}`;
}
