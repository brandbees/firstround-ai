import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const APPLY_COOKIE = "fr_apply";
const MAX_AGE = 60 * 60 * 24 * 7;

export function applyCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  };
}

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

export function encodeApplyCookie(candidateId: string, slug: string) {
  const payload = `${candidateId}.${slug}`;
  return `${payload}.${sign(payload)}`;
}

export function decodeApplyCookie(value: string | undefined, slug?: string) {
  if (!value) return null;
  const lastDot = value.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = value.slice(0, lastDot);
  const sig = value.slice(lastDot + 1);
  const split = payload.indexOf(".");
  if (split <= 0) return null;
  const candidateId = payload.slice(0, split);
  const cookieSlug = payload.slice(split + 1);
  if (!candidateId || !cookieSlug) return null;
  if (slug && cookieSlug !== slug) return null;
  if (!safeEqual(sig, sign(payload))) return null;
  return { candidateId, slug: cookieSlug };
}

export async function setApplyCookie(candidateId: string, slug: string) {
  const store = await cookies();
  store.set(APPLY_COOKIE, encodeApplyCookie(candidateId, slug), applyCookieOptions());
}

export function attachApplyCookie(response: NextResponse, candidateId: string, slug: string) {
  response.cookies.set(APPLY_COOKIE, encodeApplyCookie(candidateId, slug), applyCookieOptions());
  return response;
}

export async function readApplySession(slug?: string) {
  const store = await cookies();
  return decodeApplyCookie(store.get(APPLY_COOKIE)?.value, slug);
}
