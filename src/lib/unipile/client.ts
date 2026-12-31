import { logEvent } from "@/lib/log";
import { unipileApiKey, unipileBaseUrl } from "./config";
import { UnipileError, UnipileNotConfiguredError, type UnipileErrorBody } from "./errors";

const TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

export type UnipileRequest = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, string | number | undefined | (string | number)[]>;
  body?: unknown;
  /** Set to false for calls that must never be retried (e.g. invitations). */
  retry?: boolean;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt: number) {
  return Math.min(1000 * 2 ** (attempt - 1), 4000);
}

async function readErrorBody(response: Response): Promise<{ body: UnipileErrorBody; json: boolean }> {
  const text = await response.text().catch(() => "");
  if (!text) return { body: {}, json: false };
  try {
    return { body: JSON.parse(text) as UnipileErrorBody, json: true };
  } catch {
    return { body: {}, json: false };
  }
}

function retryAfterSeconds(response: Response) {
  const raw = response.headers.get("retry-after");
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null;
}

/**
 * Single entry point for the Unipile Methods API. The API key never leaves this
 * module, request/response bodies are never logged, and only safe calls retry.
 */
export async function unipileFetch<T>(request: UnipileRequest): Promise<T> {
  const apiKey = unipileApiKey();
  if (!apiKey) throw new UnipileNotConfiguredError();

  const method = request.method ?? "GET";
  const url = new URL(`${unipileBaseUrl()}${request.path}`);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, String(item));
    } else {
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {
    "X-API-KEY": apiKey,
    accept: "application/json",
  };
  if (request.body !== undefined) headers["content-type"] = "application/json";

  let attempt = 0;
  while (attempt < MAX_ATTEMPTS) {
    attempt += 1;
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      if (attempt < MAX_ATTEMPTS && request.retry !== false) {
        await sleep(backoffMs(attempt));
        continue;
      }
      logEvent("warn", "unipile.request_failed", { method, path: request.path, attempt });
      throw new UnipileError({ status: 504, type: "api/timeout", detail: "Request to Unipile failed" });
    }

    if (response.ok) {
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    }

    const { body } = await readErrorBody(response);
    const type = body.type ?? `http/${response.status}`;
    const retryAfter = retryAfterSeconds(response);
    const error = new UnipileError({
      status: response.status,
      type,
      detail: body.detail ?? body.title ?? null,
      reqId: body.req_id ?? body["req-id"] ?? null,
      retryAfter,
    });

    // Only Unipile's own 429 and infrastructure errors are retried. A
    // provider/too_many_requests already reached LinkedIn and must not be
    // hammered again automatically.
    const canRetry =
      request.retry !== false &&
      (error.isUnipileRateLimit || response.status === 500 || response.status === 502 || response.status === 504) &&
      attempt < MAX_ATTEMPTS;

    if (canRetry) {
      await sleep(Math.min(retryAfter ? retryAfter * 1000 : backoffMs(attempt), 5000));
      continue;
    }

    logEvent("warn", "unipile.request_error", {
      method,
      path: request.path,
      status: response.status,
      type,
      reqId: error.reqId ?? undefined,
    });
    throw error;
  }

  throw new UnipileError({ status: 502, type: "api/internal_error", detail: "Unipile retries exhausted" });
}
