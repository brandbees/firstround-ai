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
