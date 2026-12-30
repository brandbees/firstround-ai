/** Provider key used by Unipile Hosted Auth for LinkedIn (spec enum is lowercase). */
export const LINKEDIN_PROVIDER = "linkedin";

/** Hosted Auth links are short-lived; 10 minutes is plenty for a recruiter. */
export const HOSTED_AUTH_TTL_MS = 10 * 60 * 1000;

/**
 * Builds the POST /v2/auth/link body.
 *
 * The two Unipile variants are mutually exclusive: `providers` links a new
 * account, `account_id` reconnects an existing one. LinkedIn options live
 * under `config.linkedin` and the field names come from the OpenAPI spec:
 * `allow_methods` (NOT `authentication_methods`), `products`,
 * `allow_product_selection`.
 *
 * Kept as a pure function so the exact payload shape can be unit tested.
 */
export function buildHostedAuthBody(input: {
  nonce: string;
  expiresOn: string;
  redirectUri: string;
  reconnectAccountId?: string | null;
  methods: string[];
  products: string[];
}) {
  const body: Record<string, unknown> = {
    expires_on: input.expiresOn,
    redirect_uri: input.redirectUri,
    state: input.nonce,
  };

  if (input.reconnectAccountId) {
    body.account_id = input.reconnectAccountId;
    return body;
  }

  body.providers = [LINKEDIN_PROVIDER];
  body.config = {
    // We never offer proxy or country overrides: no IP-rotation tooling.
    global: {
      allow_user_proxy_override: false,
      allow_user_country_override: false,
    },
    linkedin: {
      allow_methods: input.methods,
      products: input.products,
      // Only one product is allowed, so skip the product-selection screen.
      allow_product_selection: false,
    },
  };
  return body;
}
