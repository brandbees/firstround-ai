# FirstRound AI — Architecture, Risk, and Sprint Plan

**Status:** Kickoff planning · Sprint 1 Day 1 (Tue 22 Dec 2026)  
**Owner:** Awais · Team: Awais, Haris · Stakeholder: Hassan  
**Customer #1:** BrandBees — Head of Sales / Outbound B2B Sales Closer  
**Channel:** `#firstround-ai` · Stand-up: 4:30 PM PKT (never 5:00 PM PKT)  
**Bar:** In-house product used on a real hire. UI must look human-made. No vibe-code, no AI slop, from any screen or angle.

Sources merged into this plan:

1. Slack kickoff (Hassan, Awais)
2. `PROJECT_GUIDE.md` (session rulebook)
3. Boss spec: *FirstRound AI — Complete Sprint 1–4 Plan of Action & Core Working Spec*

This document is the working engineering plan. Every technical decision goes in the Decision Log.

---

## 1. What we are actually building

A hiring manager types one sentence. The product returns a Role Pack (Ideal Candidate Profile, salary/perks estimate, interview script + role-play), a shareable 5–7 minute live AI voice interview, and a ranked shortlist with evidence.

Customer #1 is ourselves. If BrandBees would not trust this shortlist for a real closer hire, the sprint is not done.

### Core loop (Sprint 1)

1. Hiring manager types one plain sentence.
2. AI asks three clickable questions: work mode + location, seniority + monthly budget band, top 3 dealbreakers (AI suggests role-specific options).
3. System generates the Role Pack:
   - Ideal Candidate Profile: must-haves, experience signals, instant disqualifiers
   - Salary, commission, and perks benchmark — **labelled AI estimate**
   - Interview script: 4–5 structured questions + one ~2-minute live scenario + pay/availability check
4. Role gets a shareable link (`/apply/[slug]`). Candidate consents, uploads LinkedIn PDF or CV, then starts now or books a slot.
5. Live AI voice interview, hard 7-minute server cap. Audio + transcript + exact API cost stored.
6. Scoring LLM grades transcript + CV against the rubric. Manager sees ranked shortlist, quotes, red flags, pay-band match, CSV export.

BrandBees Sales disqualifiers from the boss spec (confirm with Hassan on Day 1): Upwork/Fiverr-only bidding, junior tenure, agency founder, out-of-band pay. These belong to the BrandBees Head of Sales seed only. They are not a global rubric.

### Multi-role pack (locked 2026-12-23)

The product is not a one-role system. Each new role gets its own JD, must-haves, dealbreakers, questions, expected answers, and scoring.

1. HR or the client types what they need.
2. AI drafts a full JD: duties, stack, experience, pay estimate, must-haves, and dealbreakers.
3. The user reviews, edits, and saves that JD.
4. After save, AI builds that role’s questions, expected answers, and scoring criteria.
5. Interview and scoring always use that role pack. AI drafts. A person approves.

There is no global scoring rule set. LinkedIn and autopilot stay out of this lock.

### What the product is not

- A LinkedIn scraper, auto-connect bot, auto-viewer, or auto-messenger.
- A public talent marketplace (Sprint 3).
- A billing product (Sprint 4).
- A salary oracle. Benchmarks stay labelled estimates until we have licensed market data.

---

## 2. Boss spec vs what we will build

The complete boss spec is the product intent. Several LinkedIn items in that spec conflict with LinkedIn's User Agreement, with Hassan's own first Slack guardrail, and with `PROJECT_GUIDE.md`.

| Boss spec item | Plan |
|---|---|
| 30-second Ideal Candidate Builder + 3 questions + Role Pack | Sprint 1. Ship. |
| Salary / commission / perks benchmark | Sprint 1. Ship, labelled AI estimate, manager-editable. |
| Scheduling: start now or book slot + reminders | Sprint 1. Ship. |
| 5–7 min OpenAI Realtime voice + role-play + 7-min cap + cost log | Sprint 1. Ship. Biggest Day-1 risk. |
| CV / LinkedIn PDF upload | Sprint 1. Ship. |
| Ranked shortlist, highlights, red flags, CSV (`pipeline.csv` shape) | Sprint 1. Ship. |
| Inbound `/apply/:roleSlug` | Sprint 1. Ship. |
| Optional candidate "Sign in with LinkedIn" | Official OAuth only. Can wait until after voice works. Not a sourcing engine. |
| Connect hiring manager's LinkedIn via Unipile / Chrome extension / cloud session | **Reject.** Unofficial automation. |
| Auto search, profile pull, fit score from inside LinkedIn | **Reject.** Scraping / copying LinkedIn data. |
| Safe-Limits Engine: warm-up, daily invite/view/message caps, 45–180s random delays, business-hours windows, consistent IP, 429 auto-pause, risk sliders | **Reject.** These controls exist to run automation under LinkedIn's detectors. They do not create permission. |
| Throttled auto-invites from the connected account | **Reject.** |
| Sprint 2 exit: "50 candidates sourced from connected LinkedIn with zero warnings" | **Replace.** Sprint 2 exit = licensed search + score + human Send. |
| Public job board + opt-in talent pool (score 80+) | Sprint 3. Ship with separate pool consent. |
| Video, seats, Paddle, SEO pages | Sprint 4. |
| `$49` Hire Pass + `$29 / $79 / $199` | Sprint 4. Confirm entitlements with Hassan. LinkedIn sourcing is **not** a paid feature. |
| "Interview powered by FirstRound AI" badge | Sprint 1 optional, subtle, candidate-visible. |

### Locked recommendation

| Topic | Decision | Why |
|---|---|---|
| Sprint 1 scope | Builder + estimate + scheduling + voice + shortlist. No LinkedIn connect. | Voice quality is the Day-1 risk. Guide already deferred LinkedIn. |
| LinkedIn automation | Do not build auto-invite, auto-view, auto-message, Chrome extension, cloud session, cookie reuse, or unofficial LinkedIn APIs. | User Agreement §8.2 and LinkedIn Help ban bots, plugins, and AI agents that automate activity or copy profile data. |
| Sprint 2 sourcing | Licensed people-data API + AI scoring + drafted note + **human** Send. | Original Safe Search Zone. Proxycurl was sued and shut down. |
| Candidate LinkedIn | Optional official Sign in with LinkedIn later. Sprint 1 = PDF/CV. | Official OAuth is allowed. Session scraping is not. |
| Unipile vs extension vs cloud session | All three rejected for sourcing/invites. Schema stores no LinkedIn passwords, cookies, or session tokens. | Day-1 "spike" result is this evaluation, not a prototype of those paths. |
| Stack | Next.js App Router + TypeScript + PostgreSQL 16 + Docker Compose on existing Webdock VPS. Caddy HTTPS. Prisma. | Awais's call. Mic needs HTTPS. |
| Voice | OpenAI Realtime over WebRTC, start with `gpt-realtime-2.1-mini`. Confirm live model id Day 1. | Cost target. |
| Scoring / profile | OpenAI chat model. One provider in Sprint 1. | Guide. |
| Auth | Auth.js for managers. Candidates use signed apply tokens. | Guide. |
| Email | Resend | Guide. |
| Files | Local Docker volume for CVs in Sprint 1 | Guide. Backups before real PII. |
| Payments | Paddle in Sprint 4 | Pakistan payouts. |
| Cost logging | Every interview writes tokens + USD from Day 1 | Business requirement. |

If Hassan still requires LinkedIn auto after this review, that is a written business decision with ban/legal ownership on the company — and it stays out of this engineering plan. Detection-evasion, session reuse, and unofficial LinkedIn automation will not be implemented.

---

## 3. Decision Log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-22 | Stack: Next.js (TypeScript) + PostgreSQL | One codebase, fast to ship |
| 2026-12-22 | Docker Compose on existing Webdock test VPS | Access already available |
| 2026-12-22 | Caddy + HTTPS on Webdock subdomain until a real domain | Microphone requires a secure context |
| 2026-12-22 | ORM: Prisma | Schema + migrations in Sprint 1 |
| 2026-12-22 | Pin Prisma ORM 7.10.1, not Prisma 8 | Prisma 8 is still RC (Dec 2026). Sprint 1 needs a stable client, JSON fields, and migrations |
| 2026-12-22 | Voice: OpenAI Realtime `gpt-realtime-2.1-mini` over WebRTC | Cost target; confirm live model id before coding |
| 2026-12-22 | Scoring + Ideal Candidate Builder: OpenAI chat model | One provider for Sprint 1 |
| 2026-12-22 | Log tokens and cost per interview from Day 1 | Margin requirement |
| 2026-12-22 | Hard 7-minute cap enforced on the server | Never trust a browser timer |
| 2026-12-22 | Sprint 1 candidates upload CV or LinkedIn PDF; no manager LinkedIn connect | Boss spec Step 2 rejected; PDF path kept |
| 2026-12-22 | No LinkedIn auto-invite, scraping, session connect, extension, or Safe-Limits Engine | LinkedIn ToS; account-ban risk |
| 2026-12-22 | Sprint 2 outreach: licensed API + draft note + human Send | Original Safe Search Zone |
| 2026-12-22 | No `linkedin_accounts` session table in Sprint 1 schema | Nothing to connect; no credential store |
| 2026-12-22 | Salary/perks always labelled "AI estimate" | No licensed compensation dataset in Sprint 1 |
| 2026-12-22 | Data model follows boss tables, minus LinkedIn session fields | Keep Role Pack / schedule / score split |
| 2026-12-22 | Payments in Sprint 4: Paddle | Pakistan payouts |
| 2026-12-22 | Quality bar: BrandBees dogfood is a real hire | Customer #1 is ourselves |
| 2026-12-22 | UI lock: human-made recruiter tool; no vibe-code / AI slop on any screen | Awais requirement. Customer #1 will use this on a live hire |
| 2026-12-23 | Multi-role packs: each role has its own JD, must-haves, dealbreakers, questions, expected answers, and scoring | HR lock. BrandBees Head of Sales is the first seed, not a global rubric. AI drafts; a person approves. LinkedIn and autopilot stay out. |

---

## 4. Product quality bar

### Hiring manager

- One sentence in, a usable Role Pack out in under a minute.
- Each role keeps its own JD, must-haves, dealbreakers, questions, expected answers, and scoring. BrandBees outbound sales is the first seed, not the only pack.
- Salary line always says estimate, currency, market, and work mode. Manager can edit numbers.
- Shortlist ranks with quoted evidence, not a naked score.
- Manager can override rank and add a note. The model does not hire.
- CSV matches BrandBees `pipeline.csv` once Hassan shares a sample.

### Candidate

- `/apply/[slug]` works on phone.
- Plain-language recording consent before the mic starts.
- Interviewer: short questions, one at a time, UK client price-pushback role-play.
- Pakistani and UK English accents are a Day-1 test.
- Hard stop at 7 minutes with a calm close.
- Start now vs schedule slot, both obvious.

### Visual / copy — UI lock (must hold on every screen)

This is a ship gate, not a polish-later item. A screen that works but looks generated does not ship.

**Direction**

- **Product.** A hiring desk for a founder or manager: define the role, run a short voice screen, rank people with evidence.
- **Character.** Calm, exact, a little warm. Recruiter at a desk, not a chatbot demo.
- **World.** Paper shortlists, interview rooms, pipeline tables, quiet office light. Neutrals tinted like paper and ink. One accent only.
- **Moments.** The ranked shortlist (score + quote) and the live interview room (timer, consent, mic state). Richness lives here. Chrome stays quiet.
- **Signature.** Every score sits next to a transcript quote. Salary always carries a small “Estimate” label. Used the same way everywhere.

**Must**

- Looks like a tool a person designed for hiring. Dense enough to work in, calm enough to trust.
- Not a default template, and not a decorated landing. Real layout, real hierarchy, real BrandBees copy.
- One type family for UI. Weights 400 and 500. Sentence case. Tabular numbers for scores, pay, and time.
- 4px spacing grid. Same row height in lists. Aligned labels, icons, and numbers.
- One neutral ramp, three text roles, one accent for the primary action or the one number that matters.
- Hairline borders. No glow, no gradient surfaces, no gradient text.
- One line-icon set, one size, one stroke. No emoji in the UI.
- Copy says what the control does. No hype, no “AI-powered” on every label, no exclamation marks, no “Welcome back!”
- Empty, error, mic-denied, and loading states written like a person.
- Hover, focus, and keyboard states exist and stay inside the palette.
- Phone and desktop both designed, not shrunk.
- Powered-by badge, if shown, stays small quiet text.

**Must not appear (AI slop tells)**

- Purple/blue gradients, glowing buttons, blobs, orbs, glass cards, sparkle icons
- Uppercase tracked labels, weight 800 headings, rainbow stat cards
- Equal icon-title-blurb feature cards, fake “trusted by” rows, `New` / `Beta` pills
- Placeholder names, `$123,456`, lorem, or generic “Supercharge hiring with AI”
- Looping pulse, bounce, shimmer, or cards that jump on hover
- A screen that would still fit if the product name were swapped

**Check before any UI day is done**

Ask: would Hassan believe a recruiter built this for BrandBees? If it looks like a weekend AI mock, redo it.

### Engineering

- API key never in the browser.
- Postgres not on the public internet.
- Secrets in git-ignored `.env`. `.env.example` with empty values.
- Migrations for every schema change.
- No candidate PII or CV text in logs.

---

## 5. Architecture (Sprint 1)

```
Hiring manager browser          Candidate browser
        |                              |
        | HTTPS                        | HTTPS + mic
        v                              v
                 Caddy (TLS)
                     |
                     v
              Next.js app
               /    |    \
              /     |     \
     PostgreSQL   OpenAI   Resend
     (internal)   chat     email
                    |
                    | short-lived Realtime token
                    v
           Candidate <--WebRTC--> OpenAI Realtime
```

### Rules

- Server mints a short-lived Realtime session. Browser never sees `OPENAI_API_KEY`.
- Interview state: `scheduled → consented → in_progress → completed | aborted | expired`.
- At 7:00 the **server** ends the session.
- On end: persist transcript, usage, cost; enqueue scoring.
- Scoring uses Role Pack + CV parse + transcript. Structured JSON, then render.
- CV files stored by id, never by candidate email.

### Data model

Boss spec asked for 7 stack-agnostic tables. We keep that split. We add `users`, `interview_costs`, and `audit_log` because auth and Day-1 cost logging need them. We do **not** create `linkedin_accounts`.

| Table | Purpose | Key fields |
|---|---|---|
| `users` | Hiring managers | id, email, name |
| `roles` | Job config | id, owner_id, title, work_mode, location, slug, status |
| `ideal_profiles` | Role Pack spec | role_id, must_haves_json, red_flags_json, rubric_json, interview_script_json |
| `comp_benchmarks` | Pay output | role_id, base_min, base_max, currency, commission_notes, perks_json, sources_json, is_estimate |
| `candidates` | Applicants (Sprint 1) and later sourced rows | id, role_id, name, email, linkedin_url, cv_file_url, parsed_profile_json, fit_score, source, consent_at |
| `interview_schedules` | Slots + reminders | id, candidate_id, scheduled_at, timezone, reminder_sent, status |
| `interview_sessions` | Live calls | id, candidate_id, audio_url, transcript_json, duration_sec, status, started_at, ended_at |
| `interview_scores` | Rubric + cost pointer | session_id, total_score, category_scores_json, red_flags_json, highlights_json, api_cost_usd |
| `interview_costs` | Token-level cost | interview_session_id, model, input_tokens, output_tokens, cached_tokens, audio_seconds, cost_usd |
| `audit_log` | Who did what | actor, action, entity, created_at |

Sprint 2, only after a licensed vendor is approved:

| Table | Purpose |
|---|---|
| `sourced_candidates` | provider, provider_id, role_id, profile_json, score, status |
| `outreach_drafts` | note_text, profile_url, drafted_at, sent_manually_at |

`candidates.source` values in Sprint 1: `inbound`, `invite_manual`. Later: `licensed_api`.

### Routes

| Route | Who | Purpose |
|---|---|---|
| `/login` | Manager | Auth.js |
| `/roles/new` | Manager | One-sentence builder |
| `/roles/[id]` | Manager | Role Pack, link, shortlist |
| `/roles/[id]/export.csv` | Manager | CSV |
| `/apply/[slug]` | Candidate | Welcome, consent, upload, start or book |
| `/apply/[slug]/live` | Candidate | Voice interview |
| `/api/realtime/session` | Candidate token | Mint ephemeral Realtime session |
| `/api/interviews/[id]/complete` | Server | Cap, persist, score |
| `/ops/costs` | Manager | Tokens and USD |

---

## 6. Voice, cost, and the 7-minute cap

OpenAI bills Realtime per token. Official rates (OpenAI pricing page, checked 22 Dec 2026):

| Model | Audio in / 1M | Cached audio in / 1M | Audio out / 1M | Text in / 1M | Text out / 1M |
|---|---|---|---|---|---|
| `gpt-realtime-2.1-mini` | $10.00 | $0.30 | $20.00 | $0.60 | $2.40 |
| `gpt-realtime-2.1` | $32.00 | $0.40 | $64.00 | $4.00 | $24.00 |

Boss target ~$0.13/interview is a **target**. Day 7 gate allows ~$0.13–$0.25. Measure 5–10 Day-1 calls (quiet room, Pakistani English, UK English, phone, laptop). If mini cannot hold the sales role-play, measure full `gpt-realtime-2.1` before promising $0.13.

GPT-Live at $0.05/min active is ~$0.35 for 7 minutes before scoring. Misses the target. Stay on Realtime mini unless Day 1 quality fails.

Server cap:

- `started_at` written on session create.
- Server ends the OpenAI session at 7 minutes.
- UI shows remaining time; UI is not the authority.
- Cost row written even if scoring fails.

Interview covers: intro verification, 3–4 role questions, ~2-minute live scenario, pay and availability.

---

## 7. LinkedIn — risk analysis of the boss spec

### 7.1 What the spec asks engineering to build

Step 2 of the complete spec is the core differentiator in Hassan's document:

- Manager connects their own LinkedIn (Unipile, Chrome extension, or cloud session).
- System turns the Ideal Candidate Profile into LinkedIn / Sales Navigator searches.
- Pulls profiles inside daily quotas, dedupes, scores 0–100, queues <290-char notes.
- Safe-Limits Engine: 7-day warm-up, 15–20 invites/day, 25–40 views/day, 15–20 messages/day, 45–180s random delays, local business hours, auto-pause on 429 / warning / checkpoint, consistent IP, user risk sliders.
- Sprint 2 ships throttled invites. Paid tiers advertise "LinkedIn safe-limits sourcing".

### 7.2 Policy facts

- LinkedIn User Agreement §8.2 prohibits scrapers, crawlers, browser plugins, bots, and unauthorised automation that adds contacts, sends messages, or copies profile data. It also prohibits bypassing access controls or use limits.
- LinkedIn Help ("Prohibited software and extensions") names crawlers, bots, extensions, and AI agents that copy data or automate activity. Tools that ask for credentials or session tokens are called out.
- LinkedIn can restrict, suspend, or permanently limit accounts.
- Official path: LinkedIn APIs, approved partners, OAuth. Official APIs do not grant a general auto-invite firehose.
- Proxycurl shut down after LinkedIn sued.

### 7.3 Why Safe-Limits does not make this safe

Warm-up, caps, random delays, business hours, consistent IP, and pause-on-429 are controls for running prohibited automation. They lower the chance of a fast ban. They do not create permission. A restricted founder account during the BrandBees hire is a sales problem.

Hassan's first Slack note already banned scraping, auto-connect, and auto-message. The later spec reversed that. `PROJECT_GUIDE.md` recorded the risk and deferred design. This plan keeps the first guardrail.

Randomised "human-like" delays, view quotas, and warm-up ramps will not be designed here. Their purpose is to look less automated to LinkedIn.

120 invites/day (raised earlier) and 15–20 invites/day (this spec) are both automation volumes. LinkedIn publishes no official numeric cap. Hitting a hidden limit typically blocks invites for about a week.

### 7.4 Connect approaches Hassan asked Awais to evaluate on Day 1

| Approach | Verdict |
|---|---|
| Unipile or similar unofficial LinkedIn API | Reject for search/invite. Still unofficial automation. Extra vendor + credential risk. |
| Lightweight Chrome extension in the user's signed-in browser | Reject. LinkedIn bans extensions that automate activity or copy data. |
| Dedicated cloud session with consistent IP | Reject. Session handling + ToS + account-takeover risk. |
| Official Sign in with LinkedIn | Allowed later for candidate identity (name/email/photo). Not sourcing. |
| Licensed people-data API | Sprint 2. Read the product-use licence first. Apollo standard terms often block powering an external product. PDL is the cleaner licence conversation. Test Pakistan outbound-sales coverage before paying. |
| Human Send | Compliant outreach. Product drafts; human acts. |

Day 1 "LinkedIn architecture spike" = write this evaluation into the Decision Log and get Hassan's written lock. It is not a prototype of Unipile or an extension.

### 7.5 What Sprint 2 may automate

- Boolean-style criteria from the Ideal Candidate Profile.
- Licensed API search.
- Score against must-haves and red flags.
- Draft a connection note under LinkedIn's **current** character limit (confirm live; do not hardcode 290 if the UI limit differs).
- Show a profile URL for the human to open.
- Record marked sent / skipped.

Email to licensed contact emails, with unsubscribe and a real BrandBees identity, is a separate channel and needs anti-spam review before any send.

### 7.6 If auto-invite is forced later

- Founder / recruiter LinkedIn restricted during the live hire.
- Customer accounts restricted after launch.
- Vendor shutdown (Proxycurl pattern).
- Unlicensed profile copies.
- Paid tiers selling "safe LinkedIn sourcing" that the first warning destroys.

Paid plans in §13 must not list LinkedIn automation as an included feature.

---

## 8. Other risks

| Risk | Impact | Mitigation |
|---|---|---|
| Voice fails on PK/UK accents or mobile mics | Unusable interviews | Day 1 spike before builder UI |
| $0.13 target missed | Margin story breaks | Per-call cost log; short agent turns; 7-min cap; Day 7 band $0.13–$0.25 |
| Salary benchmark treated as fact | Bad offer | Label AI estimate; manager edits |
| Scoring bias / fake evidence | Wrong hire | Require transcript quotes; manager override; Hassan Day 4 calibration with 3 personas |
| CV prompt injection | Score manipulation | CV text untrusted; structured output; no tools from CV |
| No recording consent | Legal / ethical | Block mic until consent stored |
| PII on a single VPS | Leak | Private Postgres, disk perms, backups |
| HTTPS / domain delay | Mic blocked | Caddy on Webdock subdomain Day 1 |
| Sprint 1 over-scope | Miss Day 5 live test | LinkedIn auto, job board, video, billing stay out |
| Missing BrandBees script | Generic interview | Hassan Day 1 deliverable |
| Single VPS, no backup | Data loss | Nightly dump from Day 1 |
| Timezones | Missed interviews | Store UTC, show candidate timezone + PKT for managers |
| OpenAI outage | Interview fails | Honest error + reschedule; no fake completion |
| Day 7 landing page + 10 founder tests | Distracts from dogfood | Only if Days 1–6 are green; otherwise internal Go |

---

## 9. Team split (from boss spec, LinkedIn spike rewritten)

| Person | Sprint 1 |
|---|---|
| Awais | Stack, repo, VPS, schema, auth, Role Pack API, scoring, LinkedIn **evaluation write-up** (reject unofficial connect) |
| Haris | Realtime WebRTC POC, builder UI, candidate portal, live room, timer/captions, audio upload |
| Hassan | BrandBees rubric, must-haves, dealbreakers, 2-minute objection role-play; Day 4 internal interviews; Day 5 invites with his approval on every message; Day 6 human vs AI top-3 |

Stand-up 4:30 PM PKT. Day 5 needs candidate names and consent before Day 4 ends.

---

## 10. Sprint 1 — 22–28 Dec 2026

**Boss deliverable:** 30-sec builder, comp benchmark, scheduling, 7-min voice, ranked shortlist, LinkedIn architecture locked.  
**Our lock:** LinkedIn architecture locked as **no unofficial connect**.  
**Exit:** BrandBees candidates screened live.

### Day 1 — Tue 22 Dec — Kickoff, stack, schema, voice POC

- [ ] Awais: stack lock, repo, Docker Compose, Caddy, Prisma schema (tables in §5, **no** `linkedin_accounts`)
- [ ] Awais: auth scaffolding; Postgres private; `.env.example`
- [ ] Awais: write LinkedIn evaluation (this doc §7) and get Hassan to confirm in Slack
- [ ] Haris: Realtime WebRTC POC — consent stub, hard 7-minute timer, audio capture, cost logger
- [ ] Haris + Awais: measure latency, PK accent, UK accent, phone vs laptop; log USD per test call
- [ ] Hassan: BrandBees rubric, must-haves, dealbreakers, 2-minute client objection prompt
- [ ] Nightly Postgres backup
- [ ] Voice POC page follows §4 UI lock (quiet chrome, no slop tells)

**End of day (boss):** staging up; 1 test voice call connects; LinkedIn approach decided.  
**Our LinkedIn decision:** unofficial connect rejected; PDF + later licensed API.

### Day 2 — Wed 23 Dec — Builder + comp benchmark

- [ ] Awais: Builder API — 1-line input + 3 questions → Role Pack JSON + salary/commission/perks estimate
- [ ] Haris: Employer UI — sentence, 3 clicks, review/edit profile, comp, script
- [ ] Seed BrandBees Head of Sales role
- [ ] Shareable `/apply/[slug]` created with the role

**End of day:** "Outbound B2B sales closer in Pakistan" produces a BrandBees Role Pack and candidate link.

### Day 3 — Thu 24 Dec — Candidate portal, PDF, scheduling

- [ ] Awais: LinkedIn PDF / CV upload + parser + schedule backend + Resend confirmation/reminder
- [ ] Haris: Candidate portal — welcome, consent, upload, Start now vs Schedule
- [ ] Optional official Sign in with LinkedIn only if Day 3 is otherwise done; else defer
- [ ] Desktop + mobile pass

**End of day:** candidate uploads PDF and either schedules or opens the live room.

### Day 4 — Fri 25 Dec — Live room + scorer

- [ ] Awais: scoring — transcript + CV vs rubric → 0–100, red flags, quotes, exact cost
- [ ] Haris: live room wired to Role Pack script, timer, captions, audio save
- [ ] Hassan: 3 internal interviews — strong closer, weak Upwork bidder, out-of-band pay — tune tone and score
- [ ] Server cap verified

**End of day:** full interview under 7 minutes, scorecard, logged cost.

### Day 5 — Sat 26 Dec — Shortlist + live BrandBees test

- [ ] Sortable shortlist, highlight player (or transcript jump if clips slip), red-flag tags, CSV
- [ ] Subtle powered-by badge
- [ ] Hassan invites candidates; **he approves every invite message**; no automated LinkedIn send
- [ ] Watch first live calls

**End of day:** real candidates complete the interview and land on the shortlist.

### Day 6 — Sun 27 Dec — Calibration

- [ ] Hassan: review shortlist, call top 2–3, check AI top-3 vs his picks
- [ ] Fix audio/mobile edges
- [ ] Re-measure cost; caching on
- [ ] Comp benchmark page only if core flow is stable

**End of day:** shortlist review under 15 minutes; cost per interview known.

### Day 7 — Mon 28 Dec — Go/No-Go at 4:30 PM PKT

- [ ] Mic-denied, refresh, cap-at-7:00, OpenAI error, backup restore
- [ ] Copy pass
- [ ] Full UI pass against §4: every manager, candidate, and interview screen. Fail = no ship
- [ ] Public salary/generator landing + 10 founder shares **only if** BrandBees loop already works
- [ ] Report measured cost to Hassan

**Sprint 1 will not include:** LinkedIn connect, Safe-Limits Engine, auto-invites, job board, video, Paddle, team seats, 100 SEO pages.

---

## 11. Day 7 Go / No-Go (boss gates, kept)

**GO to Sprint 2 if:**

- At least 50% of invited candidates complete the interview
- Hassan reviews the shortlist in under 15 minutes
- AI top-3 matches his human picks
- Per-interview AI cost stays in ~$0.13–$0.25
- 3+ outside founders want to try it, or 1 offers to pay

**PIVOT / KEEP INTERNAL if:**

- Under 30% candidate completion, or
- Zero external founder interest

BrandBees still keeps the internal hiring engine either way.

**Sprint 2 engineering Go** also requires: LinkedIn unofficial connect still rejected, and a licensed data vendor whose contract allows our use.

---

## 12. Sprint 2 — 29 Dec 2026 – 4 Jan 2027

**Boss deliverable:** LinkedIn connect + Safe-Limits + throttled invites + 50 sourced candidates with zero warnings.  
**Our deliverable:** licensed sourcing + fit score + human Send. Same hiring outcome, allowed path.

### Day 1 — Tue 29 Dec

- [ ] Vendor trial (PDL first unless licence/coverage fails)
- [ ] 20 BrandBees-like queries: Pakistan, outbound sales, closer titles
- [ ] Hit rate, stale roles, missing skills

### Day 2 — Wed 30 Dec

- [ ] `sourced_candidates` + criteria from Ideal Candidate Profile
- [ ] Map must-haves / red flags to vendor fields
- [ ] Keep / reject review UI

### Day 3 — Thu 31 Dec

- [ ] AI fit score 0–100 with field evidence
- [ ] Dedupe against existing pipeline

### Day 4 — Fri 1 Jan

- [ ] Draft note under live LinkedIn character limit
- [ ] Copy note, open profile, mark sent, skip
- [ ] No automated click, no LinkedIn session

### Day 5 — Sat 2 Jan

- [ ] Optional email draft if licence allows contact email
- [ ] Unsubscribe + BrandBees identity
- [ ] No send until Hassan approves copy

### Day 6 — Sun 3 Jan

- [ ] Pipeline: sourced → drafted → sent manually → interview link sent
- [ ] Conversion counts

### Day 7 — Mon 4 Jan

- [ ] Source a BrandBees batch
- [ ] Hassan sends invites himself
- [ ] Go/No-Go on vendor coverage and note quality

**Sprint 2 will not include:** Unipile, extension, cloud session, warm-up bot, random action delays, auto-view, auto-invite, 429-evasion loop.

---

## 13. Sprint 3 — 5–11 Jan 2027 — Job board + talent pool

**Boss exit:** first 25 AI-verified candidates opted into the public pool.

- [ ] Public job page (BrandBees first)
- [ ] Apply → same interview flow
- [ ] Separate opt-in for talent pool (not bundled with interview consent)
- [ ] Pool shows score 80+ with role family and work mode; no surprise PII dump
- [ ] Candidate withdraw
- [ ] Rate-limit public apply

---

## 14. Sprint 4 — 12–18 Jan 2027 — Video, seats, Paddle, SEO

**Boss exit:** first paying external customers via Paddle.

### Pricing to confirm with Hassan

| Tier | Price | Included (engineering reading) |
|---|---|---|
| Free | $0 | Unlimited salary/profile reports + 1 interview link (up to 5 candidates) |
| One-Time Hire Pass | $49 / role / 60 days | 1 role, up to 40 interviews, scheduling, CSV |
| Starter | $29/mo | 2 roles, 30 interviews/mo, scheduling, CSV |
| Growth | $79/mo | 10 roles, 120 interviews/mo, custom branding |
| Agency | $199/mo | Unlimited roles, 350 interviews/mo, team seats, client shortlist links |

Remove "LinkedIn safe-limits sourcing" from every paid tier until a **licensed** sourcing feature exists. Then name it as people-data search + human outreach, not LinkedIn automation.

### Build

- [ ] Optional video, off by default, separate consent
- [ ] Team review seats
- [ ] Paddle products above; sandbox payout to Pakistan
- [ ] Programmatic salary pages only with estimate labels and unique useful copy — 100 thin pages can wait
- [ ] Usage metering: interviews consumed vs plan

---

## 15. Environment and ops

```
DATABASE_URL=
OPENAI_API_KEY=
RESEND_API_KEY=
AUTH_SECRET=
APP_URL=
```

- Caddy TLS. App + Postgres on a private Docker network.
- SSH keys only.
- Daily backup, 7-day keep.
- OpenAI usage alert before BrandBees live day.
- Rotate any key that lands in Slack.

---

## 16. Open questions for today's 4:30 PM PKT stand-up

1. Written lock: LinkedIn unofficial connect stays out; Sprint 2 = licensed API + human Send?
2. BrandBees rubric, dealbreakers, and 2-minute role-play script from Hassan — for that role only. Other roles get their own pack after JD save.
3. Sample `pipeline.csv` for export columns.
4. OpenAI API key on the VPS today.
5. Webdock subdomain for HTTPS.
6. Day 5 candidate list + who collects consent.
7. Comp currency: PKR, remote USD, or both.
8. Audio/CV retention period.
9. Confirm Sprint 4 prices, including $49 Hire Pass.
10. Production domain (can wait if subdomain works).

---

## 17. Sources

- Boss spec: Complete Sprint 1–4 Plan of Action & Core Working Spec
- Slack kickoff notes
- `PROJECT_GUIDE.md`
- LinkedIn User Agreement (effective 3 Nov 2025), §3.4 and §8.2
- LinkedIn Help: Prohibited software and extensions
- LinkedIn Help: Invitation limit reached (no published numeric cap)
- OpenAI API pricing, GPT-Realtime rates (checked 22 Dec 2026)
