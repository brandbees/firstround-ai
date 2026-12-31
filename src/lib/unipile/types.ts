function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Defensive, minimal view of a Unipile Account object. Vendor payloads are not
 * schema-validated on purpose: a field Unipile adds or renames must never make
 * the webhook or the account list fail.
 */
export type VendorAccount = {
  id: string;
  name: string | null;
  status: string | null;
  isLocked: boolean;
  products: Record<string, string> | null;
  memberId: string | null;
};

export function readAccount(raw: unknown): VendorAccount | null {
  const record = asRecord(raw);
  const id = asString(record?.id);
  if (!record || !id || !id.startsWith("acc_")) return null;

  const metadata = asRecord(record.metadata);
  const productStatuses = asRecord(metadata?.products_connection_status);
  const products: Record<string, string> = {};
  if (productStatuses) {
    for (const [key, value] of Object.entries(productStatuses)) {
      const status = asString(value);
      if (status) products[key] = status;
    }
  }

  return {
    id,
    name: asString(record.name),
    status: asString(record.status),
    isLocked: record.is_locked === true,
    products: Object.keys(products).length ? products : null,
    memberId: asString(record.user_id),
  };
}

export type WebhookEvent = {
  id: string;
  type: string;
  accountId: string | null;
  accountName: string | null;
  state: string | null;
  payload: Record<string, unknown> | null;
};

/** Reads the documented event envelope: id, type, account_id, account_name, payload. */
export function readWebhookEvent(raw: unknown): WebhookEvent | null {
  const record = asRecord(raw);
  const id = asString(record?.id);
  const type = asString(record?.type);
  if (!record || !id || !type) return null;

  const payload = asRecord(record.payload);
  const state = asString(record.state) ?? asString(payload?.state);

  return {
    id,
    type,
    accountId: asString(record.account_id),
    accountName: asString(record.account_name),
    state,
    payload,
  };
}

const VENDOR_STATUSES = new Set([
  "running",
  "disconnected",
  "errored",
  "partial",
  "degraded",
]);

/** Maps a Unipile account/product status onto one of our local statuses. */
export function mapVendorStatus(value: string | null | undefined) {
  const normalised = value?.trim().toLowerCase() ?? "";
  if (!normalised) return "pending" as const;
  if (VENDOR_STATUSES.has(normalised)) {
    return normalised as "running" | "disconnected" | "errored" | "partial" | "degraded";
  }
  return "errored" as const;
}

/** LinkedIn hides out-of-network names in search results ("LinkedIn Member"). */
export function isMaskedName(name: string | null | undefined) {
  if (!name) return true;
  const value = name.trim().toLowerCase();
  return value === "" || value === "linkedin member";
}

export type ProfileIdentity = {
  name: string | null;
  headline: string | null;
  location: string | null;
  publicIdentifier: string | null;
};

/** Reads identity fields from a full profile response (where the real name lives). */
export function readProfileIdentity(raw: unknown): ProfileIdentity {
  const record = asRecord(raw);
  if (!record) return { name: null, headline: null, location: null, publicIdentifier: null };

  const parts = [asString(record.first_name), asString(record.last_name)].filter(Boolean);
  const locationRecord = asRecord(record.location);

  return {
    name: asString(record.display_name) ?? asString(record.name) ?? (parts.length ? parts.join(" ") : null),
    headline: asString(record.headline) ?? asString(record.description),
    location: asString(record.location) ?? asString(locationRecord?.name),
    publicIdentifier: asString(record.public_identifier),
  };
}

export type SearchUser = {
  id: string;
  name: string;
  publicIdentifier: string | null;
  profileUrl: string;
  headline: string | null;
  location: string | null;
};

/** Reads one person from a LinkedIn people-search result (defensive). */
export function readSearchUser(raw: unknown): SearchUser | null {
  const record = asRecord(raw);
  const id = asString(record?.id);
  if (!record || !id) return null;

  const publicIdentifier = asString(record.public_identifier) ?? asString(record.publicIdentifier);
  const profileUrl =
    asString(record.profile_url) ??
    asString(record.public_profile_url) ??
    (publicIdentifier ? `https://www.linkedin.com/in/${publicIdentifier}` : "");
  if (!profileUrl) return null;

  const parts = [asString(record.first_name), asString(record.last_name)].filter(Boolean);
  const name =
    asString(record.name) ??
    asString(record.display_name) ??
    (parts.length ? parts.join(" ") : null) ??
    asString(record.username) ??
    "LinkedIn member";

  const locationRecord = asRecord(record.location);
  const location = asString(record.location) ?? asString(locationRecord?.name);

  return {
    id,
    name,
    publicIdentifier,
    profileUrl,
    headline: asString(record.headline),
    location,
  };
}

export type SearchPage = { users: SearchUser[]; cursor: string | null };

/** Reads a paginated search response: `{ data: [...], cursor }`. */
export function readSearchPage(raw: unknown): SearchPage {
  const record = asRecord(raw);
  const rows = Array.isArray(record?.data) ? record.data : [];
  const users = rows.map(readSearchUser).filter((user): user is SearchUser => user !== null);
  const cursor = asString(record?.cursor) ?? asString(record?.next_cursor) ?? null;
  return { users, cursor };
}
