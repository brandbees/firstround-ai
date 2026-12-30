const DEFAULT_UNIPILE_BASE = "https://api.unipile.com/v2";

function readEnv(key: string) {
  const value = process.env[key]?.trim();
  return value ? value : null;
}

function readFlag(key: string) {
  return readEnv(key)?.toLowerCase() === "true";
}

function readList(key: string) {
  const raw = readEnv(key);
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

/** Unipile REST base, always without a trailing slash. */
export function unipileBaseUrl() {
  return (readEnv("UNIPILE_API_BASE") ?? DEFAULT_UNIPILE_BASE).replace(/\/+$/, "");
}

export function unipileApiKey() {
  return readEnv("UNIPILE_API_KEY");
}

export function unipileWebhookSecret() {
  return readEnv("UNIPILE_WEBHOOK_SECRET");
}

/** True when we can call the Unipile Methods API. */
export function unipileApiConfigured() {
  return Boolean(unipileApiKey());
}

/** True when both the API key and the webhook signing secret are present. */
export function unipileConfigured() {
  return Boolean(unipileApiKey() && unipileWebhookSecret());
}

/**
 * Master switch. Every LinkedIn route and any future background work must check
 * this before doing anything, so the module can stay dark until the written
 * policy approval is recorded.
 */
export function linkedinModuleEnabled() {
  return readFlag("LINKEDIN_MODULE_ENABLED");
}

export function linkedinSearchEnabled() {
  return linkedinModuleEnabled() && readFlag("LINKEDIN_SEARCH_ENABLED");
}

export function linkedinSendEnabled() {
  return linkedinModuleEnabled() && readFlag("LINKEDIN_SEND_ENABLED");
}

/** LinkedIn products allowed on new connections, e.g. ["classic"]. */
export function linkedinAllowedProducts() {
  const configured = readList("LINKEDIN_ALLOWED_PRODUCTS");
  return configured.length ? configured : ["classic"];
}

/**
 * Hosted Auth methods we are willing to offer. Defaults to credentials only:
 * cookies and unilogin both hand a LinkedIn session to a third party, which is
 * the pattern LinkedIn's own help pages name as prohibited.
 */
export function linkedinAuthMethods() {
  const allowed = new Set(["credentials", "cookies", "unilogin"]);
  const configured = readList("LINKEDIN_AUTH_METHOD").filter((item) => allowed.has(item));
  return configured.length ? configured : ["credentials"];
}
