# FirstRound AI — LinkedIn Integration (Unipile API v2) — Architecture & Phase 1 Plan

> **Status:** planning only. Nothing implemented, no files changed except this document, no packages installed, no Unipile account connected, no credentials requested.
> **Date:** 2026-12-22 · **Owner:** Awais · Team: Awais, Haris · Stakeholder: Hassan
> **Scope:** account-connection foundation for LinkedIn via Unipile API v2, with search / invite / messaging explicitly gated.
> **Supersedes nothing:** `PLANNING.md` §2, §7.4 and the Decision Log currently **reject** Unipile by name. This document requires a written owner override before Phase 1 starts.

**Sources used**

1. This repository (`d:\Workspace\firstround-ai`) — inspected file by file.
2. Unipile official docs: `developer.unipile.com/v2.0/...` (OpenAPI **v2.86.0**, 198 documented paths), plus `unipile.com` product/pricing/terms pages.
3. LinkedIn User Agreement (effective 3 Nov 2025) and LinkedIn Help "Prohibited software and extensions".

---

## Contents

- [A. Existing repository analysis](#a-existing-repository-analysis)
- [B. Reusable components](#b-reusable-components)
- [C. Unipile API v2 feasibility](#c-unipile-api-v2-feasibility)
- [D. LinkedIn policy & account risk](#d-linkedin-policy--account-risk)
- [E. Recommended architecture](#e-recommended-architecture)
- [F. Database schema](#f-database-schema)
- [G. Backend structure & API routes](#g-backend-structure--api-routes)
- [H. Frontend architecture](#h-frontend-architecture)
- [I. Webhooks & synchronization](#i-webhooks--synchronization)
- [J. Account protection & safeguards](#j-account-protection--safeguards)
- [K. Day 1 architecture decision document](#k-day-1-architecture-decision-document)
- [L. Phase 1 execution plan](#l-phase-1-execution-plan)
- [M. Phase 2–4 roadmap](#m-phase-24-roadmap)
- [N. Estimates](#n-estimates)
- [O. Open questions](#o-open-questions)
- [P. Final recommendation](#p-final-recommendation)

---

## A. Existing repository analysis

### A.1 Stack actually installed (`package.json`)

| Layer | Reality in repo |
|---|---|
| Framework | Next.js **16.5.3**, App Router, Turbopack via `next.config.ts` (`@tailwindcss/turbopack`), React **19.3.1** |
| Language | TypeScript 5, `strict: true`, path alias `@/* → ./src/*` |
| DB | PostgreSQL 16 (`docker-compose.yml`), Prisma **7.10.1**, generator `provider = "prisma-client"` → `src/generated/prisma`, driver adapter `@prisma/adapter-pg`, config `prisma.config.ts` |
| Auth | next-auth **5.0.0-beta.32**, Credentials provider + bcryptjs, JWT session strategy |
| Validation | `zod` **4** (currently used only in `src/auth.ts`) |
| AI | OpenAI Realtime over WebRTC, raw `fetch` (`src/app/api/realtime/session/route.ts`) |
| UI | Tailwind v4 + CSS variables (`src/app/globals.css`), `src/components/ui/*`, `lucide-react` |
| Ops | `Dockerfile` (node:24-alpine, `npx prisma migrate deploy && npm start`), `docker-compose.prod.yml` + `Caddyfile`, `scripts/backup.ps1` |

### A.2 Implemented vs planned

**Implemented:** Prisma schema + `prisma/migrations/20261222052615_init/`, `prisma/seed.ts`, Auth.js login (`src/auth.ts`, `src/app/login/*`), route gate (`src/proxy.ts`), desk list (`src/app/page.tsx`), voice POC (`src/app/voice/*`, `src/app/api/realtime/{session,audio,complete}`), costs API (`src/app/api/costs/route.ts`), health (`src/app/api/health/route.ts`), Docker/Caddy/backup.

**Documented in `PLANNING.md` but not built:** role builder, `/roles/[id]`, `/apply/[slug]`, interview scoring service, Resend email, CSV export, `/ops/costs`, Paddle.

### A.3 Findings that constrain this integration

| # | Finding | Evidence | Impact |
|---|---|---|---|
| 1 | **Two independent auth gates**, allowlisting only `/login`, `/api/auth`, `/api/health` | `src/auth.ts:39-45`, `src/proxy.ts:3-5` | Public webhook + hosted-auth callback are blocked until both are updated |
| 2 | Role **hardcoded by slug** in two places | `src/app/page.tsx:21`, `src/app/api/realtime/session/route.ts:42` (`"brandbees-head-of-sales"`) | Sourcing is per-role; slug must be replaced before Phase 2 |
| 3 | `Candidate.email` is **NOT NULL** | `prisma/schema.prisma:92`, `migration.sql:69` | Sourced LinkedIn people usually have no email → Phase 2 migration + edits at `src/app/api/realtime/session/route.ts:52`, `src/app/page.tsx:92` |
| 4 | **`AuditLog` exists and is never written** | `prisma/schema.prisma:167-173`; no `auditLog.create` in `src/` | Extend it instead of adding a parallel audit table |
| 5 | **No background jobs / queue** | no worker, no `after()`, no in-app cron | Search pagination (Phase 2) needs a DB-backed job, not Redis |
| 6 | **No webhook infrastructure** | only Auth.js + 4 custom handlers | Signature verification + idempotency built from scratch |
| 7 | **No test runner** | `package.json` has no `test` script | Phase 1 adds one via `tsx --test` (`tsx` already a devDependency) |
| 8 | **No logger / error tracker** | `console` only; inline `NextResponse.json({ error })` | Add a tiny redacting logger in Phase 1 |
| 9 | Dead component with **non-existent CSS tokens** | `src/components/app-header.tsx` uses `bg-hairline`, `bg-card`, `text-ink*` (not in `globals.css`) | Do not reuse; `app-shell.tsx` is the live shell |
| 10 | Single-tenant: no org/team model | `User.roles Role[]` | Ownership = user; no Unipile Scopes in Phase 1 |
| 11 | `next.config.ts` sets `proxyClientMaxBodySize: "25mb"` | fine for audio | no change needed |

### A.4 Key repository paths

```
prisma/schema.prisma                  # 11 models, 4 enums
prisma/seed.ts                        # BrandBees role + ideal profile (upsert by slug)
prisma/migrations/20261222052615_init/migration.sql
src/auth.ts                           # NextAuth config + authorized() allowlist
src/proxy.ts                          # route gate matcher (Next 16 proxy convention)
src/lib/{prisma,cap,cost,audio-store}.ts
src/app/page.tsx                      # desk: hardcoded slug, pipeline table, role brief
src/app/voice/{page.tsx,voice-room.tsx}
src/app/login/{page.tsx,login-form.tsx,actions.ts}
src/app/api/auth/[...nextauth]/route.ts
src/app/api/health/route.ts
src/app/api/costs/route.ts
src/app/api/realtime/{session,audio,complete}/route.ts
src/components/{app-shell,app-header,wordmark}.tsx
src/components/ui/{button,input,panel,table}.tsx
src/types/next-auth.d.ts
scripts/{backup.ps1,backup.sh,schedule-backup.ps1}
Dockerfile · docker-compose.yml · docker-compose.prod.yml · Caddyfile · .env.example
PLANNING.md                           # §2/§7 reject Unipile by name
```

---

## B. Reusable components

| Existing asset | Decision | Why |
|---|---|---|
| `src/lib/prisma.ts` | **Reuse as-is** | Single client, Pg adapter, dev singleton |
| `src/auth.ts`, `src/proxy.ts`, `src/types/next-auth.d.ts` | **Modify (additive)** | `session.user.id` = recruiter identity for ownership |
| `src/components/ui/{button,input,panel,table}.tsx` | **Reuse** | `Table` already supports `align="right"` + `tabular-nums` |
| `src/components/app-shell.tsx` | **Modify** `nav` array | Add Accounts / Sourcing entries |
| `src/app/page.tsx` pipeline table | **Extend later** | Already renders `candidate.source` and `fitScore` |
| `InterviewEvent` (`type` + `payloadJson`) | **Pattern reuse** | Same event-log mental model |
| `InterviewScore` shape | **Pattern reuse** for fit scoring | Consistent shortlist rows |
| `src/lib/cost.ts` | **Do not reuse** for Unipile | Unipile bills per connected account, not per call — usage is counted, not priced |
| `.env.example`, `Dockerfile`, `docker-compose.prod.yml` | **Extend** | `env_file: .env` means new vars flow automatically |
| `src/app/api/health/route.ts` | **Extend** (env presence only) | Never call Unipile from health (would burn rate budget) |
| `zod` | **Use for all new bodies + webhook payloads** | Already a dependency |

Roughly 60% of platform primitives (DB, auth, UI kit, deploy) are reusable; the integration layer, job runner, webhook plumbing and audit writer are new.

---

## C. Unipile API v2 feasibility

> Base URL `https://api.unipile.com/v2`, header `X-API-KEY`, HTTPS only — [`/v2.0/reference/api-usage`](https://developer.unipile.com/v2.0/reference/api-usage). Errors follow RFC 7807 `{ object, type, status, title, detail, req_id }` — [`/v2.0/reference/error-responses`](https://developer.unipile.com/v2.0/reference/error-responses).

### C.1 Endpoint matrix

| # | Operation | Endpoint | Technically supported | LinkedIn policy status | Documented rate limit |
|---|---|---|---|---|---|
| 1 | Create hosted-auth link | `POST /v2/auth/link` | Yes | Connection method is **not** an authorized LinkedIn pathway | Core API (no limiter) |
| 2 | List / get / sync / delete accounts | `GET /v2/accounts/`, `GET / PATCH / DELETE /v2/accounts/{id}`, `POST /v2/accounts/{id}/sync` | Yes | Vendor-side state only; no LinkedIn entitlement | Core API |
| 3 | Webhooks | `POST / GET / PATCH / DELETE /v2/webhooks/endpoints/`, `GET /v2/webhooks/conversations/`, `POST /v2/webhooks/events/{id}/replay` | Yes | Neutral (transport only) | Core API |
| 4 | Classic people search | `POST /v2/{account_id}/linkedin/search/people` | Yes — filters: `keywords`, `network_distance[1-3]`, `location[]`, `current_company[]`, `past_company[]`, `school[]`, `connections_of`, … | **Prohibited** (copying search results / profiles) | 10/min + 100/day per route per account |
| 5 | Search from URL / parameter lookup | `POST /v2/{account_id}/linkedin/search` `{url}`, `GET …/linkedin/search/parameters` | Yes — **people searches max 10 results/page** | **Prohibited** | same |
| 6 | Sales Navigator / Recruiter search | `POST …/linkedin/sales-navigator/search/people`, `POST …/linkedin/recruiter/search/people` | Yes (product activation required) | **Prohibited** for our automation | same |
| 7 | Profile retrieval | `GET /v2/{account_id}/users/{user_id}` (`me` = self), `?with_sections=linkedin_*` | Yes | Copying other members' profiles violates §8.2; **own** profile fine | **1 request/second** |
| 8 | Relation request (invite + note) | `POST /v2/{account_id}/users/me/relation-requests` `{ user_id, message? }` | Yes — note only *"if supported by the provider"* | **Prohibited** ("add or download contacts") | **1 per 10 s, 50/day** |
| 9 | Messaging | `POST /v2/{account_id}/chats/send`, `…/users/{user_id}/chat`, `…/chats/{chat_id}/messages/send` | Yes | **Prohibited** ("send or redirect messages") | 10/min + 100/day |
| 10 | Checkpoint / custom auth | `POST /v2/auth/intent`, `/v2/auth/checkpoint{,/request,/resend}` | Yes | Existence confirms LinkedIn challenges occur | Core API |

### C.2 Operation detail (Phase 1 surface)

**1. `POST /v2/auth/link`** — [reference](https://developer.unipile.com/v2.0/reference/createauthlink), [guide](https://developer.unipile.com/v2.0/docs/authenticate-with-hosted-auth)

- Two **mutually exclusive** variants: *link new* (`providers`, `expires_on`, `redirect_uri` required) vs *reconnect* (`account_id`). Never combine them.
- Response `{ link }` → redirect the browser there.
- Callback: success appends `account_id` + `provider` + your `state`; failure appends `error_title`.
- `state` is echoed **also in the `account.add` / `account.reconnect` webhook payload**.
- Optional: `config.global.wait_initial_sync`, `config.global.allow_user_proxy_override`, `config.global.allow_user_country_override`; `domain` requires a Unipile-verified hostname.
- LinkedIn options: `config.linkedin.authentication_methods` ∈ `credentials | cookies | unilogin` (**default `["credentials","unilogin"]`**) and `products` (`classic`, `company`, `recruiter`, `sales_navigator`).

**2. Accounts** — [status lifecycle](https://developer.unipile.com/v2.0/docs/status-lifecycle)

- `status` ∈ `running | disconnected | errored | partial | degraded`; per-product `metadata.products_connection_status.{product}` ∈ `running | disconnected | errored`; `is_locked` = API access blocked by billing.
- `account.add` is the **ready signal**; `account.status.running` is only emitted for an existing account/product.
- Duplicate link → **403 `api/already_exists`** (existing `acc_…` in `detail`); account cap → **409 `api/account_limit_reached`**; vendor restriction → **403 `api/account_restricted`** ([link an account](https://developer.unipile.com/v2.0/docs/link-an-account)).

**3. Webhooks** — [configure](https://developer.unipile.com/v2.0/docs/configure-a-webhook)

- Header **`unipile-signature: t=<ts>,v0=<hex>`**, `v0 = HMAC_SHA256(secret, "${t}.${rawBody}")`; secret from `GET /v2/webhooks/endpoints/{id}` (`secret` field).
- Verify against **raw bytes**, constant-time compare, reject stale timestamps (>300 s).
- Endpoint must return 2xx **within 5 s**; retries at **+2 s** and **+12 s**, then failed.
- Envelope: `{ id (evt_…), created_at, account_id, account_provider, account_name, account_scope_id, application_id, application_production, type, payload }`.
- **LinkedIn `relation.new` / `follower.new` may be delayed up to 6 hours** ("requires rate limited polling") — [realtime](https://developer.unipile.com/v2.0/docs/realtime), [event types](https://developer.unipile.com/v2.0/reference/webhooks-realtime-event-types).

**4. Rate limiting** — [rate limit](https://developer.unipile.com/v2.0/reference/rate-limit), [rate limits](https://developer.unipile.com/v2.0/docs/rate-limits), [provider limits](https://developer.unipile.com/v2.0/docs/provider-limits-and-restrictions)

- Counted **per connected account, per route**, fixed windows; defaults **10/min and 100/day per route**, profile **1/s**, invite **1 per 10 s and 50/day**.
- Headers: `x-ratelimit-limit | -remaining | -reset`; `retry-after` on 429.
- `429 api/too_many_requests` = Unipile stopped it (follow `retry-after`); `429 provider/too_many_requests` = it **reached LinkedIn** (unreliable retry timing).
- **Cached GET responses do not count** toward limits (default TTL 1 h, max 30 days) — [caching](https://developer.unipile.com/v2.0/docs/caching).

### C.3 Operation detail (Phase 2/3 surface — not implemented now)

**Classic people search** `POST /v2/{account_id}/linkedin/search/people`
- Body: `keywords` (string), `network_distance` (`[1,2,3]`), `location[]`, `current_company[]`, `past_company[]`, `school[]`, `connections_of` (IDs resolved via `GET …/linkedin/search/parameters` with `LOCATION | COMPANY | SCHOOL | …`).
- Pagination: `cursor`; **people searches are limited to 10 results per page** (documented on `POST …/linkedin/search`).
- `POST …/linkedin/search` `{ url }` performs a search from a LinkedIn Classic search URL — treat the URL as untrusted (SSRF risk) and allow `linkedin.com` only.

**Profile** `GET /v2/{account_id}/users/{user_id}`
- `user_id` = provider id or `me`; `with_sections` accepts `linkedin_*`, `linkedin_experience`, `linkedin_education`, `linkedin_skills`, `linkedin_certifications`, … plus `_preview` variants.
- Docs warn: *"LinkedIn may throttle sections requests when too many calls are made in a short time"* → previews first, cache, full sections only for shortlisted rows. Vendor limit **1 request/second**.

**Relation request** `POST /v2/{account_id}/users/me/relation-requests`
- Body `{ user_id (required), message?, specifics.linkedin.user_email? }` — `user_email` only for Sales Navigator ids (`ACw…`).
- `message` is optional *"if supported by the provider"* → never claim a note was delivered; record what the API returned.
- Read-back: `GET …/users/me/relation-requests?type=sent`; cancel/accept exist. **No decline/expire webhook** → polling required.

**Messaging** `POST /v2/{account_id}/chats/send` (first message), `…/users/{user_id}/chat`, `…/chats/{chat_id}/messages/send`.

**InMail / contracts** `GET /v2/{account_id}/linkedin/inmail-credits?service=classic|recruiter|sales_navigator`, `GET …/linkedin/contracts` — consumes the recruiter's paid credits.

### C.4 LinkedIn-specific linking facts ([docs](https://developer.unipile.com/v2.0/docs/linkedin-link-accounts))

- **credentials** = *"A new session is created for Unipile and will appear in the Active sessions list in LinkedIn settings"*; **cookies** = *"the session is shared from an existing browser session"* (`li_at`, `li_a`); **unilogin** = browser-extension session handoff.
- Vendor recommendation: *"If you want to use Recruiter features, it's recommended to authenticate accounts using cookies for better compatibility."*
- Products: `classic`, `company`, `recruiter`, `sales_navigator`. **`recruiter` and `sales_navigator` cannot coexist on one Unipile account** — two accounts if both are needed.
- Deactivated product → `403 api/insufficient_permissions`; its realtime events are not emitted.
- Proxy: automatic proxy by default; `custom_proxy` supported; `allow_user_proxy_override` / `allow_user_country_override` are opt-in global flags.

### C.5 Vendor statements that matter contractually

- FAQ on `unipile.com/linkedin-api/`: *"Is this an official LinkedIn integration? **No.** Unipile is not affiliated with, endorsed by, or sponsored by LinkedIn."*
- FAQ on `unipile.com/pricing/`: for LinkedIn, WhatsApp and Instagram *"Unipile operates through reverse engineering"*; and *"Do I need to follow LinkedIn's Terms of Service…? **Absolutely.** You must always respect LinkedIn's TOS."*
- `unipile.com/terms-of-use/`: French law, exclusive jurisdiction Commercial Court of Roanne; no public LinkedIn indemnity clause.
- Pricing: ~49 €/$55 per month up to 10 connected accounts, then per account (5.00 €/account/mo at 11–50); **no usage-based fees**; free trial up to 10 accounts.
- Security: SOC 2 Type II (confirmation effective 19 Oct 2025), GDPR claims, EU-only storage (Scaleway/OVH France), **optional non-EU routing proxies** for LinkedIn/WhatsApp.
- Provider-limits page: the limiter is a *safety net*; LinkedIn also watches *"account age and history, activity spread over days and weeks, regular or robotic intervals, reply and acceptance rates, or spam reports."*

---

## D. LinkedIn policy & account risk

### D.1 Applicable LinkedIn text

**User Agreement §8.2** (effective 3 Nov 2025) prohibits, among others:

- *"Develop, support or use software, devices, scripts, robots or any other means or processes (such as crawlers, browser plugins and add-ons or any other technology) to scrape or copy the Services, including profiles and other data from the Services"*
- *"Use bots or other unauthorized automated methods to access the Services, add or download contacts, send or redirect messages…"*
- *"Copy, use, display or distribute any information (including content) obtained from the Services … without the consent of the content owner"*
- *"Override any security feature or bypass or circumvent any access controls or use limits of the Services"*

**LinkedIn Help "Prohibited software and extensions"** — not permitted: *"crawlers, bots, browser plug-ins/extensions, or AI agents that copy data, modify the appearance of, or automate activity on LinkedIn's website"*. The screening test: a tool *"avoids LinkedIn's authorized pathways … and instead asks you to directly share your LinkedIn login credentials or pass session tokens outside of standard authorization processes"*. Outcome: *"restricted functionality, or account restriction"*. Permitted: official APIs, approved partner workflows, authorized agentic tools (e.g. LinkedIn Hiring Pro for Claude via OAuth).

**Permitted path we keep:** `Sign in with LinkedIn` (OpenID `openid profile email`) for candidate identity only — already optional in `PLANNING.md` §2.

### D.2 What Unipile Hosted Auth actually does

| Method | Mechanism | Policy reading |
|---|---|---|
| `credentials` | Recruiter types LinkedIn email/password into Unipile's wizard; Unipile creates and holds a session visible in LinkedIn's active sessions | Session created by a third party on our behalf — **not an authorized pathway** |
| `cookies` | Browser `li_at` / `li_a` cookies shared into Unipile | Literally *"pass session tokens"* — named by LinkedIn Help |
| `unilogin` | Browser extension forwards the active LinkedIn session | Extension that automates/copies data — named by LinkedIn Help |

**Conclusion:** all three are technically available and all three fail LinkedIn's published test. Rate limits, pauses and human approval change detection probability, not permission (`PLANNING.md` §7.3).

### D.3 Feature classification

| Feature | Classification |
|---|---|
| Hosted-auth account connection; account list/status/sync/disconnect | **Technically supported; requires contractual/legal verification** |
| Recruiter UI storing only `acc_…` + status, with webhook sync + audit | Same — infrastructure, no LinkedIn data copied |
| Read the recruiter's **own** profile (`users/me`) to show "connected as …" | Same (lowest risk: self data) |
| **People search**, third-party profile pull, fit score on copied profiles | **Not recommended for production** (UA §8.2; restriction exposure) |
| **Automated invitations** with notes, automated follow-ups | **Not recommended for production** |
| AI-drafted note + recruiter copies it, opens profile, **sends manually** | **Technically supported and permitted** (no automation of LinkedIn) |
| Bulk sourcing, enrichment, contact emails | **Requires an alternative licensed provider** (e.g. PDL) **or manual workflow** |
| InMail at scale | **Requires alternative** (paid credits + still automation) |
| Recruiter/Sales Navigator pipeline writes | **Requires alternative** (partner-level access) |

### D.4 Honest risk statement

1. **Recruiter account restriction** — LinkedIn may restrict or degrade the accounts Hassan/BrandBees need during a live hire. Unipile itself warns the limiter does not replace good usage practices.
2. **Vendor-level availability** — connectivity is *"a dynamic state, not a permanent guarantee"* (`/v2.0/docs/provider-accounts`); reverse-engineered endpoints can break without notice; vendor can return `api/account_limit_reached` or `api/account_restricted`.
3. **Data copies** — any stored profile snapshot becomes our copy of LinkedIn data (retention, erasure, backups via `scripts/backup.ps1`).
4. **Vendor advice we decline** — "act like a human", randomized spread, multi-week ramp-up are detection-evasion techniques; we will not build them (§J).
5. **Governance** — `PLANNING.md` §2/§7.4 + Decision Log currently **reject Unipile by name**; Phase 1 needs a written override.

---

## E. Recommended architecture

```
            Recruiter browser (Auth.js JWT cookie)
                     │
      /settings/linkedin (Server Component + client islands)
                     │  same-origin fetch, session cookie
                     ▼
  ┌───────────────────────────────────────────────────────────────┐
  │ Next.js 16 route handlers (src/app/api/linkedin/**)            │
  │  auth() → ownership guard → zod → service → prisma            │
  └───────────────┬───────────────────────────────┬───────────────┘
                  │                               │
      src/lib/unipile/* (server-only)        src/lib/audit.ts
      client · config · auth · accounts          │
                  │                              ▼
                  │                          PostgreSQL
                  │                    LinkedInAccount
                  │                    LinkedInAccountUsage
                  │                    LinkedInWebhookEvent
                  │                    AuditLog (extended)
                  ▼
      https://api.unipile.com/v2  (X-API-KEY — server env only)
                  ▲
                  │ HTTPS POST (unipile-signature HMAC, raw body)
      /api/webhooks/unipile → verify → insert event (idempotent) → 200 (<5 s)
                                  └→ inline status update (no job needed in Phase 1)
```

**Trust boundaries:** API key and webhook secret live **only** in server env. The browser receives a short-lived `auth.unipile.com` URL and our own account metadata — never a LinkedIn credential, cookie or session token. No Unipile call is made from a React component.

### E.1 Locked decisions

| D# | Decision | Reason | Alternatives considered | Implications | Risks |
|---|---|---|---|---|---|
| D1 | **Raw `fetch` client, no SDK** | Repo convention is direct fetch (`realtime/session/route.ts:74`); Phase 1 needs 4 endpoints; no new dependency | Official `@unipile/sdk` (adds dep + its own versioning) | ~150 lines we own | We track API changes ourselves |
| D2 | **Hosted Auth with `authentication_methods: ["credentials"]`, `products: ["classic"]`** | Explicitly excludes `unilogin`/`cookies` (the patterns LinkedIn Help names); vendor default is `["credentials","unilogin"]` | Allow all three (less friction, more exposure) | Some recruiters hit friction; no Recruiter/Sales Nav in Phase 1 | Recruiter support needs a separate decision |
| D3 | **Disable proxy/country overrides** (`allow_user_proxy_override:false`, `allow_user_country_override:false`, no `custom_proxy`) | We do not build IP-rotation tooling | Let users pick a country (vendor feature) | One less evasion surface; possible reliability cost | Accounts may be challenged more often |
| D4 | **Ownership = `LinkedInAccount.ownerId → User.id`**, `unipileAccountId` globally unique | Mirrors `Role.ownerId`; simplest correct model | Unipile Scopes per tenant ($ + complexity), shared team accounts | No team sharing in Phase 1 | Phase 4 needs a tenant layer |
| D5 | **Store only `acc_…` + display/status metadata; zero credentials** | `PLANNING.md` Decision Log requirement | Encrypted token store (unnecessary — vendor holds the session) | Vendor owns credential lifecycle | Vendor compromise = account access; mitigated by revoking in LinkedIn settings |
| D6 | **Webhook: HMAC-SHA256 over raw body, `unipile-signature`, 5 s budget, insert-then-200** | Only documented mechanism | Secret in URL / IP allowlist (undocumented, weaker) | Route must be public; raw body before JSON parse | Header changes fail closed (acceptable) |
| D7 | **Idempotency by `externalEventId` unique** + business-key uniques | Webhooks retry (+2 s, +12 s) and can be replayed | Dedupe by body hash (weaker) | Simple, correct | Event id trusted only after signature verification |
| D8 | **No automation reachable by default**: `LINKEDIN_SEARCH_ENABLED=false`, `LINKEDIN_SEND_ENABLED=false`; Phase 1 implements neither | Separates "can" from "may" | Build then gate | Dead flags until decided | A flag could be flipped without Phase 0 sign-off → guard server-side |
| D9 | **Vendor limiter primary; our guard = hard ceiling + circuit breaker**; no delays/warm-up/multi-account | Safeguards, not evasion | "Safe-limits engine" (rejected in `PLANNING.md` §7.3) | Fewer moving parts | LinkedIn may still challenge accounts |
| D10 | **Extend existing `AuditLog`**, no `LinkedInAuditLog` | One trail; table exists and is unused | Parallel table | 4 nullable columns migration | Audit has no reader UI yet |
| D11 | **Reuse `Candidate` as the single pipeline**; no `LinkedInOutreach` model | Avoids a duplicate pipeline | Separate outreach table | Phase 2 adds `sourcedCandidateId`, nullable `email` | Touches two existing files |
| D12 | **Tests via `tsx --test`** (already a devDependency) | Zero new packages | Vitest/Jest (new deps) | `npm test` + `tests/` | Fewer matchers than Vitest |

---

## F. Database schema

### F.1 Assessment of the five proposed models

| Proposed model | Verdict |
|---|---|
| `LinkedInAccount` | **Keep**, adjusted — add `pending` to status, product statuses JSON, `isLocked`, pause fields, `lastEventAt` |
| `LinkedInOutreach` | **Reject** — duplicates `Candidate` (`linkedinUrl`, `fitScore`) and `InterviewSession`. Replace with `OutreachDraft` (Phase 2) + `InviteAttempt` (Phase 3) |
| `LinkedInWebhookEvent` | **Keep** — `externalEventId`, `eventType`, `accountId`, `payload`, `processingStatus`, `processedAt`, plus `signatureOk`, `error` |
| `LinkedInAccountUsage` | **Keep** — daily counters per operation; `@@unique([accountId, operationType, usageDate])`; add `lastRateLimitJson` |
| `LinkedInAuditLog` | **Reject** — extend `AuditLog` (D10) |

### F.2 Phase 1 migration (minimal, additive)

```prisma
enum LinkedInAccountStatus {
  pending        // link created, wizard not finished
  running
  disconnected
  errored
  partial
  degraded
  removed
}

model LinkedInAccount {
  id                String                @id @default(cuid())
  ownerId           String
  owner             User                  @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  unipileAccountId  String                @unique          // acc_…
  provider          String                @default("linkedin")
  name              String
  accountStatus     LinkedInAccountStatus @default(pending)
  productsJson      Json?                                  // metadata.products_connection_status
  requestedProducts Json?                                  // ["classic"]
  authMethodsJson   Json?                                  // ["credentials"]
  connectionMethod  String                @default("hosted_auth")
  isLocked          Boolean               @default(false)
  lastError         String?
  lastEventAt       DateTime?
  connectedAt       DateTime?
  lastSyncedAt      DateTime?
  pausedAt          DateTime?
  pauseReason       String?
  disconnectedAt    DateTime?
  createdAt         DateTime              @default(now())
  updatedAt         DateTime              @updatedAt

  usage  LinkedInAccountUsage[]
  events LinkedInWebhookEvent[]

  @@index([ownerId, accountStatus])
}

model LinkedInAccountUsage {
  id                String          @id @default(cuid())
  accountId         String
  account           LinkedInAccount @relation(fields: [accountId], references: [id], onDelete: Cascade)
  operationType     String          // account | profile | search | invite | message
  usageDate         DateTime        @db.Date
  operationCount    Int             @default(0)
  lastOperationAt   DateTime?
  lastRateLimitJson Json?           // x-ratelimit-* + retry-after snapshot

  @@unique([accountId, operationType, usageDate])
  @@index([accountId, usageDate])
}

model LinkedInWebhookEvent {
  id                String           @id @default(cuid())
  externalEventId   String           @unique            // evt_…
  eventType         String                              // account.add | account.status.running | relation.new | …
  accountId         String?                             // acc_… (plain string: event may arrive before local row)
  linkedInAccountId String?
  linkedInAccount   LinkedInAccount? @relation(fields: [linkedInAccountId], references: [id], onDelete: SetNull)
  payloadJson       Json
  signatureOk       Boolean          @default(false)
  processingStatus  String           @default("received") // received | processed | ignored | failed
  error             String?
  receivedAt        DateTime         @default(now())
  processedAt       DateTime?

  @@index([eventType, receivedAt])
  @@index([linkedInAccountId, receivedAt])
}
```

**Additive edits to existing models**

```prisma
model User {
  // …
  linkedInAccounts LinkedInAccount[]
}

model AuditLog {                      // currently unused → safe to extend
  id        String   @id @default(cuid())
  actor     String                    // existing
  action    String                    // existing
  entity    String                    // existing
  actorId   String?                   // NEW  User.id when actor is human
  actorType String   @default("user") // NEW  user | system | webhook
  entityId  String?                   // NEW
  metaJson  Json?                     // NEW  redacted only
  createdAt DateTime @default(now())
  @@index([entity, entityId])
  @@index([createdAt])
}
```

### F.3 Deferred models (Phase 2/3 — do not create now)

```prisma
// Phase 2
model SourcedCandidate {
  id             String   @id @default(cuid())
  roleId         String
  accountId      String
  providerUserId String                       // LinkedIn member id
  publicIdentifier String?
  profileUrl     String
  name           String
  headline       String?
  location       String?
  profileJson    Json?                        // redacted snapshot, retention-bound
  fitScore       Int?
  fitEvidenceJson Json?
  status         String   @default("new")
  retentionUntil DateTime?
  createdAt      DateTime @default(now())
  @@unique([roleId, providerUserId])
}

model LinkedInSearchRun { /* roleId, accountId, apiVariant, criteriaJson, cursor, pagesFetched, status, errorCode, startedAt, finishedAt */ }
model Job { /* kind, payloadJson, runAt, attempts, lockedAt, status, lastError */ }

// Phase 3
model OutreachDraft { /* roleId, sourcedCandidateId, kind, text, charCount, charLimit, model, promptVersion, approvedById, approvedAt, sentManuallyAt */ }
model InviteAttempt { /* accountId, sourcedCandidateId, providerUserId, requestId, message, status, sentAt, resolvedAt, httpStatus, errorCode */ }
```

Plus (Phase 2): `Candidate.email → String?`, `Candidate.sourcedCandidateId String? @unique`, `Candidate.providerUserId String?`, `enum CandidateSource += linkedin_unipile | licensed_api`.

### F.4 Constraints, idempotency, retention, sensitive data

- **Uniques:** `unipileAccountId` (global), `externalEventId`, later `(roleId, providerUserId)` and `(accountId, providerUserId)`.
- **Idempotency:** webhook insert keyed on `externalEventId` (duplicate → `200`, no work); callback upserts on `unipileAccountId` because redirect + `account.add` can both arrive.
- **Never persisted:** LinkedIn password, `li_at` / `li_a` cookies, session tokens, full message bodies, third-party profile blobs (Phase 1 stores none). `lastError` truncated to 300 chars and must not contain tokenised URLs.
- **Retention:** accounts cascade with `User`; webhook events **90 days**; audit **12 months**; Phase 2 profile snapshots get `retentionUntil`.
- **Migration order:** `0002_linkedin_accounts` (enum + 3 tables + `User` back-relation + `AuditLog` columns) via `prisma migrate dev --name linkedin_accounts`; Docker `CMD` already runs `migrate deploy`.

---

## G. Backend structure & API routes

### G.1 Files to create

```
src/lib/unipile/
  config.ts          # env read + validation (throws only when a route actually runs unconfigured)
  errors.ts          # UnipileError { status, type, detail, reqId }, isRetryable(), isAuthFailure()
  client.ts          # unipileFetch<T>(): X-API-KEY, 15s timeout, retry 429/5xx, redacted logging
  types.ts           # zod: UnipileAccount, AuthLinkRequest/Response, WebhookEvent
  auth.ts            # createAuthLink(), signState()/verifyState() (HMAC, 10 min TTL)
  accounts.ts        # listAccounts(), getAccount(), syncAccount(), deleteAccount(), toLocal()
  webhooks.ts        # verifySignature(rawBody, header, secret) — timingSafeEqual
  account-health.ts  # vendor status → local status + UI health label + pause decision

src/lib/linkedin/
  guards.ts          # requireOwner(accountId, userId), requireModuleEnabled(), requireFlag()
  usage.ts           # recordOperation(), todayUsage()

src/lib/audit.ts     # writeAudit({ actor, action, entity, entityId, meta }) → prisma.auditLog.create
src/lib/log.ts       # redact() + structured log({ level, event, accountId, code, reqId })

src/app/api/linkedin/accounts/route.ts                    # GET list · POST create link
src/app/api/linkedin/accounts/[accountId]/route.ts        # GET detail · DELETE disconnect
src/app/api/linkedin/accounts/[accountId]/sync/route.ts   # POST refresh
src/app/api/linkedin/accounts/[accountId]/pause/route.ts  # POST pause | resume
src/app/api/linkedin/callback/route.ts                    # GET public: state + account_id
src/app/api/webhooks/unipile/route.ts                     # POST public: signature + raw body

tests/unipile.signature.test.ts
tests/unipile.errors.test.ts
tests/linkedin.guards.test.ts
```

### G.2 Files to modify

| File | Change |
|---|---|
| `prisma/schema.prisma` | §F.2 |
| `src/auth.ts` | allow `/api/webhooks/unipile` and `/api/linkedin/callback` in `authorized()` |
| `src/proxy.ts` | same two paths in the `matcher` negation |
| `src/components/app-shell.tsx` | `nav` → add `{ href: "/settings/linkedin", label: "Accounts" }` |
| `.env.example` | §K.3 env block |
| `package.json` | `"test": "tsx --test tests/*.test.ts"` (no new dependency) |
| `src/app/api/health/route.ts` | add `linkedin: configured ? "ok" : "unconfigured"` (env only, no vendor call) |

### G.3 API contract

| Method + path | Auth | Body / query | Success | Errors |
|---|---|---|---|---|
| `POST /api/linkedin/accounts` | session | `{ }` | `201 { url, expiresOn }` | `409` already connected · `503` module/key missing · `502` vendor |
| `GET /api/linkedin/accounts` | session | – | `200 { accounts:[…] }` | `401` |
| `GET /api/linkedin/accounts/[accountId]` | session + owner | – | `200 { account, usageToday }` | `404` |
| `DELETE /api/linkedin/accounts/[accountId]` | session + owner | – | `200 { ok:true }` | `404`, `502` |
| `POST /api/linkedin/accounts/[accountId]/sync` | session + owner | – | `200 { account }` | `404`, `429`, `502` |
| `POST /api/linkedin/accounts/[accountId]/pause` | session + owner | `{ paused: boolean, reason? }` | `200` | `400`, `404` |
| `GET /api/linkedin/callback` | **public** | `?account_id&provider&state` \| `?error_title&state` | `302 → /settings/linkedin?…` | `400` bad state |
| `POST /api/webhooks/unipile` | **public**, HMAC | vendor Event object | `200 { received:true }` | `400` bad signature / expired |

**Conventions:** `NextResponse.json({ error })` matching existing handlers; Next 16 `await params` and `RouteContext<'/api/linkedin/accounts/[accountId]'>`; `zod` parse before side effects; every mutation writes `AuditLog`; every vendor call records usage + `req_id`.

**Timeouts/retries:** `AbortSignal.timeout(15_000)`; retry only `api/too_many_requests` (respect `retry-after`), `502`, `504`; exponential 1 s → 2 s → 4 s, max 2 retries; **never** auto-retry `provider/too_many_requests`.

### G.4 Error mapping (`src/lib/unipile/errors.ts`)

| Vendor `type` | Our HTTP | UI action |
|---|---|---|
| `api/too_many_requests` | `429` + `retryAfter` | "Slow down — Unipile limit. Try again in Ns." |
| `provider/too_many_requests` | `429` + pause 30 min | "LinkedIn throttled this account. Paused." |
| `provider/invalid_authorization`, `provider/invalid_credentials` | `409` | "Reconnect required" + set status `disconnected` |
| `api/already_exists` | `409` | Parse existing `acc_` from `detail`, offer "Open existing account" |
| `api/account_limit_reached` | `409` | "Account limit reached — billing" |
| `api/account_restricted` | `403` | "This account cannot be linked" |
| `api/internal_error` / `api/proxy_error` / `provider/server_error` / timeouts | `502` | "Unipile unavailable, try again" |

---

## H. Frontend architecture

**Route:** `src/app/settings/linkedin/page.tsx` — Server Component; reads Prisma by `session.user.id`; **no vendor call on render**.

| Component | File | Responsibility |
|---|---|---|
| Connect panel | `components/connected-account-panel.tsx` + child `connect-button.tsx` | POST `/api/linkedin/accounts`, then `window.location.assign(url)`; disabled while pending; `503` → "Integration not configured" |
| Account list | `components/account-list.tsx` | One `Panel` per account |
| Status badge | `components/status-badge.tsx` | running / disconnected / errored / partial / degraded / pending — label + single tone, sentence case, **no pills** (`PLANNING.md` §4) |
| Health, last sync, usage | inside `account-list.tsx` | "Last synced 2 minutes ago" · "Profile reads today 12 of 50" · "Classic running · Recruiter not connected" |
| Actions | `components/account-actions.tsx` + `actions.ts` (`"use server"`) | Disconnect (confirm), Reconnect (auth link with `account_id`), Pause/Resume; `Button variant="secondary"` |
| Notice strip | `components/account-notice.tsx` | `is_locked`, `partial`, `errored`, `api/account_restricted`, checkpoint hints — plain sentences, no exclamation marks |

**Design-system reuse:** `Panel`, `Table`, `Button`, `Input` only; 4 px grid; 40 px rows; `tabular-nums` for counts. Required states: empty ("No LinkedIn accounts connected"), loading, error, reconnect-required, locked. Desktop + mobile both designed.

**Future integration:** `/roles/[id]/sourcing` (Phase 2) reuses the same table primitives; sourced rows appear in `src/app/page.tsx` with `source = linkedin_unipile` and `fitScore`, no table rewrite.

---

## I. Webhooks & synchronization

### I.1 Receiver contract

```ts
// src/app/api/webhooks/unipile/route.ts — shape only (not implemented)
export async function POST(req: Request) {
  const raw = await req.text();                        // raw bytes BEFORE JSON.parse
  const header = req.headers.get("unipile-signature");  // "t=…,v0=…"
  if (!verifySignature(raw, header, env.UNIPILE_WEBHOOK_SECRET)) return 400;
  const event = JSON.parse(raw);                        // only after verification
  await recordEventIdempotently(event);                 // unique evt_…
  return Response.json({ received: true });             // < 5 s, no heavy work
}
```

`verifySignature` = split `t`/`v0` → `HMAC_SHA256(secret, "${t}.${raw}")` → `crypto.timingSafeEqual` → reject `|now − t| > 300`.

### I.2 Event → action map (Phase 1)

| Event | Action |
|---|---|
| `account.add` | Upsert account from payload + `GET /v2/accounts/{id}`; `state` → owner; `connectedAt`; audit |
| `account.reconnect` | Upsert; clear `disconnectedAt`/`lastError`; audit |
| `account.status.running` | `accountStatus=running`, `lastEventAt`, clear pause only if it was vendor-driven |
| `account.status.disconnected` / `.errored` | Set status + `lastError`; `pausedAt`/`pauseReason="vendor"`; UI "Reconnect required" |
| `account.status.partial` / `.degraded` | Set aggregate status; keep per-product detail in `productsJson` |
| `account.locked` / `account.unlocked` | Toggle `isLocked`; show billing message |
| `account.remove` | `accountStatus=removed`, `disconnectedAt` |
| `account.initial_sync.*` | Log only |
| `relation.new` | **Ignored in Phase 1** (no invites) — record, `processingStatus="ignored"`; note the up-to-6 h delay |
| unknown `type` | `200`, `processingStatus="ignored"` (vendor may add types) |

### I.3 Sync / reconciliation (no missed events)

1. **Webhook is primary.** 2. **On page load:** if `lastSyncedAt` older than 5 min → refresh from `GET /v2/accounts/` (Core API, no rate budget). 3. **Manual** `POST /sync`. 4. **Delivery audit:** `GET /v2/webhooks/conversations/?status=failed&created_after=…` and `POST /v2/webhooks/events/{id}/replay` as an ops runbook step. 5. **Duplicate-safe** via `externalEventId`.

---

## J. Account protection & safeguards

### J.1 What we build (safeguards, not evasion)

| Control | Implementation |
|---|---|
| Hard ceiling per account | `LinkedInAccountUsage` daily counters; `LINKEDIN_DAILY_PROFILE_FETCH_CAP=50`, `LINKEDIN_DAILY_INVITE_CAP=0` (Phase 1: sending disabled) |
| Observe vendor limiter | Persist `x-ratelimit-*` + `retry-after` into `lastRateLimitJson`; show remaining budget in UI |
| Backoff | `client.ts`: retry only `api/too_many_requests` (respect `retry-after`), `502`, `504`; 1 s → 2 s → 4 s, max 2 retries; never auto-retry `provider/too_many_requests` |
| Auto-pause | On any `429`, `provider/invalid_authorization`, `api/account_restricted`, `account.status.disconnected`: set `pausedAt` + `pauseReason`; all outbound calls short-circuit `409` until resumed |
| Manual recovery | "Reconnect" (auth link with `account_id`) and "Resume" (clears pause, writes audit) |
| Duplicate prevention | Uniques on `(accountId, providerUserId)` (Phase 3) + pre-send relation check |
| Recruiter approval | Mandatory at draft stage; no send path without `approvedById` (Phase 3) |
| Explicit consent | Connection screen states: *"FirstRound will act on your LinkedIn account through a third-party integration that LinkedIn does not authorize. LinkedIn may restrict your account."* + checkbox stored in `AuditLog` |
| Transparent usage | Per-account daily counters visible to the recruiter |
| Audit | Connect / disconnect / pause / send attempt logged with actor, status, `req_id` |

### J.2 What we explicitly do **not** build

No randomized delays · no warm-up ramps · no multi-account rotation · no IP/proxy rotation · no browser fingerprints · no cookie/UniLogin session capture · no 429-evasion loops · no "risk sliders".

Rationale: these change detection probability, not permission (`PLANNING.md` §7.3; LinkedIn Help). Unipile recommends some of them — we decline and document why.

---

## K. Day 1 architecture decision document

### K.1 One-paragraph summary for the team

> Phase 1 connects a recruiter's own LinkedIn account through Unipile Hosted Auth (credentials method only, Classic product only, no proxy/country override), stores nothing but the Unipile account id and status, keeps the API key server-side, receives status changes through signed webhooks, and exposes `/settings/linkedin` with health, last sync, daily usage, pause/resume and disconnect. Search, profile copying, invitations and messaging are **not** implemented and are guarded by server-side flags that are off; the `PLANNING.md` decision must be explicitly overridden before any of them is scheduled.

### K.2 Solution shape (locked)

- **Provider-agnostic seam:** `src/lib/unipile/*` only; vendor types never reach React components.
- **No new runtime dependencies:** no SDK, no queue, no logger package, no test framework.
- **Three new tables**, one extended table, one enum.
- **Public surface:** exactly two unauthenticated routes (callback + webhook), both narrow and verified.

### K.3 Environment variables

```dotenv
# .env.example additions
UNIPILE_API_BASE=https://api.unipile.com/v2
UNIPILE_API_KEY=
UNIPILE_WEBHOOK_SECRET=
LINKEDIN_MODULE_ENABLED=false
LINKEDIN_ALLOWED_PRODUCTS=classic
LINKEDIN_AUTH_METHOD=credentials
LINKEDIN_SEARCH_ENABLED=false
LINKEDIN_SEND_ENABLED=false
LINKEDIN_DAILY_PROFILE_FETCH_CAP=50
LINKEDIN_DAILY_INVITE_CAP=0
LINKEDIN_STATE_SECRET=            # or reuse AUTH_SECRET
```

Rules: never `NEXT_PUBLIC_*`; `config.ts` throws a readable error only when an unconfigured route actually runs (mirrors `OPENAI_API_KEY` handling at `src/app/api/realtime/session/route.ts:29`).

### K.4 Deployment requirements

- Public HTTPS for `/api/linkedin/callback` and `/api/webhooks/unipile` (existing Caddy + `APP_HOST` suffices). `redirect_uri` must be the environment's real host → **one Unipile Application per environment** (or at least separate webhook endpoints).
- `prisma migrate deploy` already runs in `Dockerfile` CMD.
- No new container in Phase 1; worker container only when Phase 2 adds paginated search.
- Register the endpoint **once per environment**: `POST /v2/webhooks/endpoints/` with `url` + `trigger_events=[account.add, account.reconnect, account.remove, account.status.running, account.status.disconnected, account.status.errored, account.status.partial, account.status.degraded, account.locked, account.unlocked]`, then read `secret` from `GET /v2/webhooks/endpoints/{id}` into `UNIPILE_WEBHOOK_SECRET`.

### K.5 Testing strategy (no new dependencies)

`npm test` → `tsx --test`:

1. **Signature** — valid / invalid / expired header, tampered body, missing secret (fixtures, no network).
2. **Error mapping** — `api/too_many_requests` → 429 + retryAfter; `provider/too_many_requests` → pause; `api/already_exists` → 409.
3. **State** — sign/verify, tamper, expiry.
4. **Ownership guard** — user A cannot read/delete user B's `accountId`.
5. **Webhook idempotency** — same `evt_` twice → one row, second 200 with no side effect.
6. **Manual E2E checklist** (real account): connect → `running` → revoke session in LinkedIn → webhook flips to `disconnected` → Reconnect works.

### K.6 Acceptance criteria (Phase 1 "done")

1. `npx prisma migrate dev` applies cleanly on a fresh clone; `npm run build` and `npm run lint` pass.
2. Recruiter connects an account and sees it `running` within ~10 s of the redirect.
3. `account.add` webhook creates/updates the row **once** even if delivered twice.
4. Revoking the session in LinkedIn settings flips the UI to "Reconnect required" without manual DB work.
5. A second recruiter cannot see the first recruiter's account (covered by test).
6. No LinkedIn credential, cookie or token exists in DB, logs or client bundle (`UNIPILE_API_KEY` absent from `.next/static`).
7. Webhook rejects a wrong signature with `400` and records nothing but a counter.
8. `/settings/linkedin` renders empty, error, locked, partial, disconnected states correctly on mobile + desktop per `PLANNING.md` §4.
9. `npm test` green; every connect/disconnect/pause has an `AuditLog` row.
10. Search / invite / message routes return `403` "not enabled" — nothing exists to call.

### K.7 Decisions the project owner must make before code

| # | Decision | Why it blocks |
|---|---|---|
| 1 | Written override of `PLANNING.md` §2/§7.4/Decision Log (Unipile rejected by name) | Legal/architecture contradiction |
| 2 | Who owns LinkedIn account-restriction liability (company / Hassan / each recruiter) | Determines consent copy + audit evidence |
| 3 | Approve `authentication_methods: ["credentials"]` only (no cookies/UniLogin/extension) | Vendor recommends cookies for Recruiter; we deliberately exclude it |
| 4 | Confirm Phase 1 products = `classic` only | Recruiter + Sales Navigator cannot coexist on one Unipile account |
| 5 | Whether Unipile may be used at all before DPA/ToS review | Spend + data-processor onboarding |
| 6 | Confirm search/send flags stay `false` this phase | Prevents scope creep into prohibited area |

---

## L. Phase 1 execution plan

### L.1 Day-by-day (5 working days, 2 engineers)

| Day | Awais (backend) | Haris (frontend/QA) |
|---|---|---|
| **D1** | `0002_linkedin_accounts` migration; `config.ts`, `client.ts`, `errors.ts`, `types.ts`; error-mapping tests | `/settings/linkedin` page shell + `account-list` / `status-badge` against seed data; `app-shell.tsx` nav entry |
| **D2** | `auth.ts` (link create + HMAC state), `POST /api/linkedin/accounts`, `GET` list, callback route, `auth.ts`/`proxy.ts` exemptions | `connect-button.tsx`; loading / 503 / 409 / empty states; mobile pass |
| **D3** | `accounts.ts` (get/sync/delete/pause), remaining routes, ownership guard + tests, `audit.ts` | `account-actions.tsx` + server actions, confirm dialogs, reconnect flow, notices |
| **D4** | `webhooks.ts` (verify + idempotency), `POST /api/webhooks/unipile`, event→action map, usage counters, health extension | Consolidated detail view: health, last sync, usage, last error; copy per §4 UI lock |
| **D5** | Register endpoint in Unipile, live connect/disconnect/reconnect on a real account, `npm test`, lint/build, runbook notes | Full UI pass (desktop + mobile), empty/error/locked states, acceptance sign-off |

### L.2 Dependencies / blockers

Unipile org + Application + API key (not requested in this document) · webhook endpoint registration · one designated recruiter account for testing · stable production HTTPS host for `redirect_uri` · owner sign-off (§K.7).

---

## M. Phase 2–4 roadmap

**Phase 2 — Candidate data integration (blocked by owner decision)**
`SourcedCandidate`, `LinkedInSearchRun`, `Job` table; paginated classic search (**10 results/page**); profile fetch with `_preview` sections + caching; fit scoring shared with interview scoring; `Candidate.email` nullable + `sourcedCandidateId`; `/roles/[id]/sourcing`. **Parallel compliant track:** licensed people-data provider (PDL) feeding the same UI.

**Phase 3 — Outreach (only after contractual/policy verification)**
`OutreachDraft` (AI note, char limit from config), recruiter approval, **manual copy → open profile → mark sent** as the default path; `InviteAttempt` + `POST …/users/me/relation-requests` behind `LINKEDIN_SEND_ENABLED` with documented 1/10 s + 50/day caps; `relation.new` acceptance handling (up to 6 h delay ⇒ polling fallback); post-acceptance messaging.

**Phase 4 — Production readiness**
Monitoring + error reporting; usage analytics; account health dashboard; security review (secret rotation, least privilege, bundle audit); retention/erasure jobs; billing alignment (per-account pricing ⇒ seat entitlement, never "LinkedIn sourcing" in a plan); scaling (worker container, `Job` concurrency, DB indexes); tenant/Scope question if external customers connect accounts.

---

## N. Estimates

Assumptions: 2 engineers, codebase as inspected, vendor tenant + key available on day 1, no redesign of the provider seam, owner reviews at the end of each phase. No AI-assist multiplier applied.

| Phase | DB | Backend | Frontend | Integration test | Security test | Deploy | **Total** |
|---|---|---|---|---|---|---|---|
| **1 — Account foundation** | 1.0 | 3.5 | 2.5 | 1.5 | 1.0 | 1.0 | **10.5 d** (8–11) |
| **2 — Candidate data** | 1.5 | 6.0 | 5.0 | 2.5 | 1.0 | 1.0 | **17 d** (14–20) |
| **3 — Outreach** | 1.0 | 4.5 | 3.5 | 2.0 | 2.0 | 1.0 | **14 d** (12–17) |
| **4 — Production** | 0.5 | 3.0 | 3.0 | 1.5 | 2.0 | 1.5 | **11.5 d** |

Calibration: one sprint ≈ 10 dev-days for this team and already contains voice/shortlist work — **Phase 1 alone fills a sprint**; Phases 2–4 are 3–4 more sprints. Phase 3 carries the highest legal risk per dev-day.

---

## O. Open questions

1. **Is the `PLANNING.md` rejection formally overridden** — by whom, in writing, with which liability owner? (Phase 1 cannot start otherwise.)
2. Has anyone reviewed Unipile's Terms (French law, Roanne jurisdiction, no visible LinkedIn indemnity) and DPA (EU storage, optional non-EU transit proxies) for our Pakistan/EU data flow?
3. Confirm **credentials-only** connection and **classic-only** product for Phase 1 — accepting that Recruiter may need a different method later and that Recruiter + Sales Navigator require **two separate Unipile accounts**.
4. Do we adopt Unipile's ceilings (50 invites/day, 10/min · 100/day per route) as our product limits, and who sets recruiter-visible daily budgets?
5. One Unipile Application per environment — acceptable? Is the Webdock HTTPS hostname stable enough to be the permanent `redirect_uri`?
6. Retention: webhook events 90 days, audit 12 months — confirm. Any account data that must be erasable on request?
7. Who signs off the consent/warning copy (Hassan / legal)?
8. Phase 2 fork: Unipile people-search (LinkedIn-prohibited) **or** licensed provider (PDL) behind the same UI? This decides the sourcing product, not the engineering.
9. `relation.new` / `follower.new` can be delayed up to 6 h — acceptable UX, or do we need polling (which consumes invite budget)?
10. Do external customers ever connect their own accounts (Phase 4 Scopes/multi-tenant), or is this internal-only?

---

## P. Final recommendation

1. **Approve Phase 1 only** — account connection, status sync, signed webhooks, usage counters, pause/resume, audit, `/settings/linkedin`. Useful on its own (recruiter account registry + health + audit), builds every reusable seam, and **automates nothing on LinkedIn**.
2. **Keep both flags off** (`LINKEDIN_SEARCH_ENABLED`, `LINKEDIN_SEND_ENABLED`) so "technically possible" never silently becomes "shipped".
3. **Treat search, profile copying, invitations and messaging as a separate owner-signed decision**, defaulting to the licensed-data + human-Send path already written in `PLANNING.md` §12; build fit-scoring and drafting once so they serve either provider.
4. **Do not** let Phase 1 grow into "Safe-Limits" tooling: no randomized delays, warm-up ramps, proxy/country overrides, cookie/UniLogin session capture. Those change detection odds, not permission.
5. **Start the DPA/ToS review in parallel** — it is the real gate for Phases 2–3 and is cheaper to discover before the schema exists.

---

### Appendix — sources

- Repository: `prisma/schema.prisma`, `prisma/migrations/20261222052615_init/migration.sql`, `src/auth.ts`, `src/proxy.ts`, `src/app/page.tsx`, `src/app/api/**`, `src/lib/**`, `package.json`, `Dockerfile`, `docker-compose*.yml`, `Caddyfile`, `.env.example`, `scripts/backup.ps1`, `PLANNING.md`.
- Unipile: [`api-usage`](https://developer.unipile.com/v2.0/reference/api-usage) · [`createauthlink`](https://developer.unipile.com/v2.0/reference/createauthlink) · [`authenticate-with-hosted-auth`](https://developer.unipile.com/v2.0/docs/authenticate-with-hosted-auth) · [`linkedin-link-accounts`](https://developer.unipile.com/v2.0/docs/linkedin-link-accounts) · [`status-lifecycle`](https://developer.unipile.com/v2.0/docs/status-lifecycle) · [`configure-a-webhook`](https://developer.unipile.com/v2.0/docs/configure-a-webhook) · [`realtime`](https://developer.unipile.com/v2.0/docs/realtime) · [`event types`](https://developer.unipile.com/v2.0/reference/webhooks-realtime-event-types) · [`rate-limit`](https://developer.unipile.com/v2.0/reference/rate-limit) · [`rate limits`](https://developer.unipile.com/v2.0/docs/rate-limits) · [`provider limits`](https://developer.unipile.com/v2.0/docs/provider-limits-and-restrictions) · [`caching`](https://developer.unipile.com/v2.0/docs/caching) · [`error-responses`](https://developer.unipile.com/v2.0/reference/error-responses) · OpenAPI `https://api.unipile.com/v2/openapi.json` (v2.86.0, 198 paths).
- Unipile commercial/legal: `unipile.com/linkedin-api/`, `/pricing/`, `/terms-of-use/`, `/security-compliance/`.
- LinkedIn: User Agreement (effective 3 Nov 2025), Help "Prohibited software and extensions".

**Status: planning only — no code written, no application files modified, no packages installed, no credentials requested, no Unipile account connected.**

