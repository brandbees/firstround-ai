import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { unipileFetch } from "./client";
import { linkedinAllowedProducts, linkedinAuthMethods } from "./config";
import { UnipileError } from "./errors";

const STATE_TTL_MS = 10 * 60 * 1000;

/** Provider key used by Unipile Hosted Auth for LinkedIn. */
export const LINKEDIN_PROVIDER = "LINKEDIN";

export type AuthStateKind = "link" | "reconnect";

export function createNonce() {
  return randomBytes(24).toString("base64url");
}

/** Only the hash is stored, so a database read can never replay a nonce. */
export function hashNonce(nonce: string) {
  return createHash("sha256").update(nonce).digest("hex");
}

export async function createAuthState(input: {
  ownerId: string;
  kind: AuthStateKind;
  targetAccountId?: string | null;
}) {
  const nonce = createNonce();
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);
  const state = await prisma.linkedInAuthState.create({
    data: {
      nonceHash: hashNonce(nonce),
      ownerId: input.ownerId,
      kind: input.kind,
      targetAccountId: input.targetAccountId ?? null,
      expiresAt,
    },
  });
  return { nonce, state, expiresAt };
}

/**
 * Single-use consumption. The database decides the winner: two concurrent
 * callers (callback + webhook) can never both get a state back.
 */
export async function consumeAuthState(input: { nonce: string; source: "callback" | "webhook" }) {
  const nonceHash = hashNonce(input.nonce);
  const result = await prisma.linkedInAuthState.updateMany({
    where: { nonceHash, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date(), consumedBy: input.source },
  });
  if (result.count !== 1) return null;
  return prisma.linkedInAuthState.findUnique({ where: { nonceHash } });
}

export async function discardAuthState(stateId: string) {
  await prisma.linkedInAuthState.delete({ where: { id: stateId } }).catch(() => undefined);
}

/**
 * Creates the Hosted Auth link. The two Unipile variants are mutually
 * exclusive: `providers` links a new account, `account_id` reconnects one.
 */
export async function createHostedAuthLink(input: {
  nonce: string;
  redirectUri: string;
  reconnectAccountId?: string | null;
}) {
  const expiresOn = new Date(Date.now() + STATE_TTL_MS).toISOString();
  const body: Record<string, unknown> = {
    expires_on: expiresOn,
    redirect_uri: input.redirectUri,
    state: input.nonce,
  };

  if (input.reconnectAccountId) {
    body.account_id = input.reconnectAccountId;
  } else {
    body.providers = [LINKEDIN_PROVIDER];
    body.config = {
      // We never offer proxy/country overrides: no IP-rotation tooling.
      global: { allow_user_proxy_override: false, allow_user_country_override: false },
      linkedin: {
        authentication_methods: linkedinAuthMethods(),
        products: linkedinAllowedProducts(),
      },
    };
  }

  const data = await unipileFetch<{ link?: string }>({
    method: "POST",
    path: "/auth/link",
    body,
    retry: false,
  });
  if (!data?.link) {
    throw new UnipileError({
      status: 502,
      type: "api/internal_error",
      detail: "Hosted auth link missing in response",
    });
  }
  return { link: data.link, expiresOn };
}
