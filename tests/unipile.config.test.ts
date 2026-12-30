import assert from "node:assert/strict";
import test from "node:test";
import {
  linkedinAllowedProducts,
  linkedinAuthMethods,
  linkedinModuleEnabled,
  linkedinSearchEnabled,
  linkedinSendEnabled,
  unipileApiConfigured,
  unipileBaseUrl,
  unipileConfigured,
} from "../src/lib/unipile/config";

const KEYS = [
  "UNIPILE_API_BASE",
  "UNIPILE_API_KEY",
  "UNIPILE_WEBHOOK_SECRET",
  "LINKEDIN_MODULE_ENABLED",
  "LINKEDIN_SEARCH_ENABLED",
  "LINKEDIN_SEND_ENABLED",
  "LINKEDIN_ALLOWED_PRODUCTS",
  "LINKEDIN_AUTH_METHOD",
] as const;

type Key = (typeof KEYS)[number];

function withEnv(values: Partial<Record<Key, string>>, run: () => void) {
  const snapshot = new Map<Key, string | undefined>();
  for (const key of KEYS) {
    snapshot.set(key, process.env[key]);
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string") process.env[key] = value;
  }
  try {
    run();
  } finally {
    for (const key of KEYS) {
      const previous = snapshot.get(key);
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  }
}

test("defaults: no credentials, module off, credentials-only auth, classic product", () => {
  withEnv({}, () => {
    assert.equal(unipileBaseUrl(), "https://api.unipile.com/v2");
    assert.equal(unipileApiConfigured(), false);
    assert.equal(unipileConfigured(), false);
    assert.equal(linkedinModuleEnabled(), false);
    assert.deepEqual(linkedinAllowedProducts(), ["classic"]);
    assert.deepEqual(linkedinAuthMethods(), ["credentials"]);
  });
});

test("base URL is normalised without a trailing slash", () => {
  withEnv({ UNIPILE_API_BASE: "https://eu.api.unipile.com/v2///" }, () => {
    assert.equal(unipileBaseUrl(), "https://eu.api.unipile.com/v2");
  });
});

test("configured requires both the API key and the webhook secret", () => {
  withEnv({ UNIPILE_API_KEY: "key_123" }, () => {
    assert.equal(unipileApiConfigured(), true);
    assert.equal(unipileConfigured(), false);
  });
  withEnv({ UNIPILE_API_KEY: "key_123", UNIPILE_WEBHOOK_SECRET: "whsec_123" }, () => {
    assert.equal(unipileConfigured(), true);
  });
});

test("search and send stay off while the module is off", () => {
  withEnv({ LINKEDIN_SEARCH_ENABLED: "true", LINKEDIN_SEND_ENABLED: "true" }, () => {
    assert.equal(linkedinSearchEnabled(), false);
    assert.equal(linkedinSendEnabled(), false);
  });
  withEnv({ LINKEDIN_MODULE_ENABLED: "true", LINKEDIN_SEARCH_ENABLED: "true" }, () => {
    assert.equal(linkedinSearchEnabled(), true);
    assert.equal(linkedinSendEnabled(), false);
  });
});

test("unknown auth methods are dropped, cookies only when requested", () => {
  withEnv({ LINKEDIN_AUTH_METHOD: "unilogin,telepathy" }, () => {
    assert.deepEqual(linkedinAuthMethods(), ["unilogin"]);
  });
  withEnv({ LINKEDIN_AUTH_METHOD: "cookies" }, () => {
    assert.deepEqual(linkedinAuthMethods(), ["cookies"]);
  });
  withEnv({ LINKEDIN_AUTH_METHOD: "telepathy" }, () => {
    assert.deepEqual(linkedinAuthMethods(), ["credentials"]);
  });
});

test("allowed products fall back to classic when the list is empty", () => {
  withEnv({ LINKEDIN_ALLOWED_PRODUCTS: "classic, sales_navigator ," }, () => {
    assert.deepEqual(linkedinAllowedProducts(), ["classic", "sales_navigator"]);
  });
  withEnv({ LINKEDIN_ALLOWED_PRODUCTS: "" }, () => {
    assert.deepEqual(linkedinAllowedProducts(), ["classic"]);
  });
});
