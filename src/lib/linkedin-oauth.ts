import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const LINKEDIN_STATE_COOKIE = "fr_li_oauth";
export const LINKEDIN_PREFILL_COOKIE = "fr_li_prefill";

const STATE_MAX_AGE = 60 * 10;
const PREFILL_MAX_AGE = 60 * 30;
const RESTORE_MAX_AGE_MS = 60 * 60 * 24 * 7 * 1000;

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

function encode(payload: string) {
  return `${payload}.${sign(payload)}`;
}

function decode(value: string | undefined) {
  if (!value) return null;
  const lastDot = value.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = value.slice(0, lastDot);
  const sig = value.slice(lastDot + 1);
  if (!safeEqual(sig, sign(payload))) return null;
  return payload;
}

export function linkedinConfigured() {
  return Boolean(process.env.LINKEDIN_CLIENT_ID?.trim() && process.env.LINKEDIN_CLIENT_SECRET?.trim());
}

export function linkedinRedirectUri() {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/api/apply/linkedin/callback`;
}

export function linkedinAuthorizeUrl(state: string) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINKEDIN_CLIENT_ID!.trim(),
    redirect_uri: linkedinRedirectUri(),
    state,
    scope: "openid profile email",
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
}

export async function setLinkedinState(slug: string, candidateId: string) {
  const nonce = randomBytes(16).toString("hex");
  const payload = `${slug}.${nonce}.${Date.now() + STATE_MAX_AGE * 1000}.${candidateId}`;
  const store = await cookies();
  store.set(LINKEDIN_STATE_COOKIE, encode(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STATE_MAX_AGE,
  });
  return nonce;
}

export async function readLinkedinState(nonce: string) {
  const store = await cookies();
  const payload = decode(store.get(LINKEDIN_STATE_COOKIE)?.value);
  store.delete(LINKEDIN_STATE_COOKIE);
  if (!payload) return null;
  const [slug, cookieNonce, expires, candidateId] = payload.split(".");
  if (!slug || cookieNonce !== nonce || !candidateId) return null;
  if (Number(expires) < Date.now()) return null;
  return { slug, candidateId };
}

function prefillCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PREFILL_MAX_AGE,
  };
}

function encodePrefill(slug: string, name: string, email: string, linkedinUrl: string) {
  const payload = Buffer.from(JSON.stringify({ slug, name, email, linkedinUrl }), "utf8").toString(
    "base64url",
  );
  return encode(payload);
}

export async function setLinkedinPrefill(
  slug: string,
  name: string,
  email: string,
  linkedinUrl = "",
) {
  const store = await cookies();
  store.set(LINKEDIN_PREFILL_COOKIE, encodePrefill(slug, name, email, linkedinUrl), prefillCookieOptions());
}

export function attachLinkedinPrefill(
  response: NextResponse,
  slug: string,
  name: string,
  email: string,
  linkedinUrl = "",
) {
  response.cookies.set(
    LINKEDIN_PREFILL_COOKIE,
    encodePrefill(slug, name, email, linkedinUrl),
    prefillCookieOptions(),
  );
  return response;
}

export async function readLinkedinPrefill(slug: string) {
  const store = await cookies();
  const payload = decode(store.get(LINKEDIN_PREFILL_COOKIE)?.value);
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      slug?: string;
      name?: string;
      email?: string;
      linkedinUrl?: string;
    };
    if (data.slug !== slug) return null;
    return {
      name: data.name?.trim() ?? "",
      email: data.email?.trim() ?? "",
      linkedinUrl: data.linkedinUrl?.trim() ?? "",
    };
  } catch {
    return null;
  }
}

export async function clearLinkedinPrefill() {
  const store = await cookies();
  store.delete(LINKEDIN_PREFILL_COOKIE);
}

export function encodeLinkedinRestore(input: {
  slug: string;
  candidateId?: string;
  name?: string;
  email?: string;
  linkedinUrl?: string;
}) {
  const payload = Buffer.from(
    JSON.stringify({
      slug: input.slug,
      candidateId: input.candidateId ?? "",
      name: input.name ?? "",
      email: input.email ?? "",
      linkedinUrl: input.linkedinUrl ?? "",
      exp: Date.now() + RESTORE_MAX_AGE_MS,
    }),
    "utf8",
  ).toString("base64url");
  return encode(payload);
}

export function decodeLinkedinRestore(value: string | undefined, slug: string) {
  const payload = decode(value);
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      slug?: string;
      candidateId?: string;
      name?: string;
      email?: string;
      linkedinUrl?: string;
      exp?: number;
    };
    if (data.slug !== slug) return null;
    if (!data.exp || data.exp < Date.now()) return null;
    return {
      candidateId: data.candidateId?.trim() ?? "",
      name: data.name?.trim() ?? "",
      email: data.email?.trim() ?? "",
      linkedinUrl: data.linkedinUrl?.trim() ?? "",
    };
  } catch {
    return null;
  }
}

type TokenResponse = { access_token?: string };
type UserInfo = { name?: string; email?: string; given_name?: string; family_name?: string };
type BasicProfile = { vanityName?: string };

async function linkedinPublicUrl(accessToken: string) {
  const response = await fetch("https://api.linkedin.com/v2/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  if (!response?.ok) return "";
  const body = (await response.json().catch(() => null)) as BasicProfile | null;
  const vanity = body?.vanityName?.trim() ?? "";
  return vanity ? `https://www.linkedin.com/in/${vanity}` : "";
}

export async function exchangeLinkedinCode(code: string) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: process.env.LINKEDIN_CLIENT_ID!.trim(),
    client_secret: process.env.LINKEDIN_CLIENT_SECRET!.trim(),
    redirect_uri: linkedinRedirectUri(),
  });
  const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const token = (await tokenRes.json().catch(() => null)) as TokenResponse | null;
  if (!tokenRes.ok || !token?.access_token) {
    throw new Error("LinkedIn token exchange failed");
  }

  const profileRes = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const profile = (await profileRes.json().catch(() => null)) as UserInfo | null;
  if (!profileRes.ok || !profile) {
    throw new Error("LinkedIn profile lookup failed");
  }

  const name =
    profile.name?.trim() ||
    [profile.given_name, profile.family_name].filter(Boolean).join(" ").trim();
  return {
    name,
    email: profile.email?.trim().toLowerCase() ?? "",
    linkedinUrl: await linkedinPublicUrl(token.access_token),
  };
}
