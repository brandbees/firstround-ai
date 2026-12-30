import assert from "node:assert/strict";
import test from "node:test";
import { buildHostedAuthBody, LINKEDIN_PROVIDER } from "../src/lib/unipile/auth-link";

const base = {
  nonce: "nonce-1",
  expiresOn: "2030-01-01T00:00:00.000Z",
  redirectUri: "https://example.com/api/linkedin/callback",
  methods: ["credentials"],
  products: ["classic"],
};

type Body = {
  expires_on?: string;
  redirect_uri?: string;
  state?: string;
  providers?: unknown;
  account_id?: string;
  config?: { global?: Record<string, unknown>; linkedin?: Record<string, unknown> };
};

test("link body sends providers as a lowercase array and no account_id", () => {
  const body = buildHostedAuthBody(base) as Body;
  assert.deepEqual(body.providers, ["linkedin"]);
  assert.equal(LINKEDIN_PROVIDER, "linkedin");
  assert.equal(body.account_id, undefined);
  assert.equal(body.expires_on, base.expiresOn);
  assert.equal(body.redirect_uri, base.redirectUri);
  assert.equal(body.state, base.nonce);
});

test("linkedin config uses allow_methods (spec field), never authentication_methods", () => {
  const body = buildHostedAuthBody(base) as Body;
  assert.deepEqual(body.config?.linkedin?.allow_methods, ["credentials"]);
  assert.deepEqual(body.config?.linkedin?.products, ["classic"]);
  assert.equal(body.config?.linkedin?.allow_product_selection, false);
  assert.equal("authentication_methods" in (body.config?.linkedin ?? {}), false);
});

test("global config keeps proxy and country overrides off", () => {
  const body = buildHostedAuthBody(base) as Body;
  assert.equal(body.config?.global?.allow_user_proxy_override, false);
  assert.equal(body.config?.global?.allow_user_country_override, false);
});

test("reconnect body sends account_id and never providers or config", () => {
  const body = buildHostedAuthBody({ ...base, reconnectAccountId: "acc_123" }) as Body;
  assert.equal(body.account_id, "acc_123");
  assert.equal("providers" in body, false);
  assert.equal("config" in body, false);
});
