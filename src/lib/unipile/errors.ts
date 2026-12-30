export type UnipileErrorBody = {
  object?: string;
  type?: string;
  status?: number;
  title?: string;
  detail?: string;
  req_id?: string;
  ["req-id"]?: string;
};

export class UnipileNotConfiguredError extends Error {
  constructor(message = "UNIPILE_API_KEY is not set") {
    super(message);
    this.name = "UnipileNotConfiguredError";
  }
}

/** Error shape documented by Unipile: RFC 7807 with a `thrower/info` type. */
export class UnipileError extends Error {
  readonly status: number;
  readonly type: string;
  readonly detail: string | null;
  readonly reqId: string | null;
  readonly retryAfter: number | null;

  constructor(input: {
    status: number;
    type: string;
    detail?: string | null;
    reqId?: string | null;
    retryAfter?: number | null;
    message?: string;
  }) {
    super(input.message ?? `Unipile error ${input.status} (${input.type})`);
    this.name = "UnipileError";
    this.status = input.status;
    this.type = input.type;
    this.detail = input.detail ?? null;
    this.reqId = input.reqId ?? null;
    this.retryAfter = input.retryAfter ?? null;
  }

  /** Unipile stopped the request before it reached LinkedIn. */
  get isUnipileRateLimit() {
    return this.type === "api/too_many_requests";
  }

  /** The request reached LinkedIn and LinkedIn throttled it. */
  get isProviderRateLimit() {
    return this.type === "provider/too_many_requests";
  }

  /** The connected account has to be re-authenticated by the recruiter. */
  get requiresReconnect() {
    return this.type === "provider/invalid_authorization" || this.type === "provider/invalid_credentials";
  }

  get isAlreadyLinked() {
    return this.type === "api/already_exists";
  }

  get isAccountLimit() {
    return this.type === "api/account_limit_reached";
  }

  get isAccountRestricted() {
    return this.type === "api/account_restricted";
  }

  /** Safe to retry automatically (no side effects assumed by the caller). */
  get isTransient() {
    return this.isUnipileRateLimit || this.status === 500 || this.status === 502 || this.status === 504;
  }
}

export type UnipileHttpError = {
  status: number;
  body: { error: string; code: string; retryAfter?: number };
};

/** Maps a thrown Unipile/unknown error onto the JSON shape the app already uses. */
export function toHttpError(error: unknown): UnipileHttpError {
  if (error instanceof UnipileNotConfiguredError) {
    return {
      status: 503,
      body: { error: "The LinkedIn integration is not configured on the server", code: "unipile/not_configured" },
    };
  }

  if (error instanceof UnipileError) {
    if (error.isUnipileRateLimit) {
      return {
        status: 429,
        body: {
          error: "Unipile is rate limiting this account. Try again shortly.",
          code: error.type,
          ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
        },
      };
    }
    if (error.isProviderRateLimit) {
      return {
        status: 429,
        body: { error: "LinkedIn throttled this account. It is paused until you resume it.", code: error.type },
      };
    }
    if (error.requiresReconnect) {
      return {
        status: 409,
        body: { error: "This LinkedIn account needs to be reconnected", code: error.type },
      };
    }
    if (error.isAlreadyLinked) {
      return {
        status: 409,
        body: { error: "This LinkedIn account is already connected", code: error.type },
      };
    }
    if (error.isAccountLimit) {
      return {
        status: 409,
        body: { error: "Unipile account limit reached. Remove an account or raise the limit.", code: error.type },
      };
    }
    if (error.isAccountRestricted) {
      return {
        status: 403,
        body: { error: "Unipile blocked this LinkedIn account from being linked", code: error.type },
      };
    }
    if (error.type === "api/inactive_subscription") {
      return {
        status: 503,
        body: {
          error: "The Unipile subscription is not active. Activate a plan in the Unipile dashboard, then try again.",
          code: error.type,
        },
      };
    }
    if (error.type === "api/invalid_parameters" || error.type === "provider/invalid_parameters") {
      return {
        status: 400,
        body: { error: "Unipile rejected the request parameters", code: error.type },
      };
    }
    return {
      status: 502,
      body: { error: "Unipile returned an error. Try again in a moment.", code: error.type },
    };
  }

  return {
    status: 502,
    body: { error: "Unipile is unavailable right now. Try again in a moment.", code: "unipile/unavailable" },
  };
}

