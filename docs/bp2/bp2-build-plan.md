# BusinessPulse 2.0 — build plan for this codebase

**Status:** decisions D1–D9 approved December 14, 2026 · M1 and M2 built December 14, M3 December 23 · BP2-01 in `docs/PROJECTS.md`
**Turns into code:** the [technical requirements](BusinessPulse-2.0-Technical-Requirements-and-System-Architecture.md)
and the [90-day backlog](BusinessPulse-2.0-90-Day-MVP-Backlog.md). **Builds on:**
`pulse-plan.md` and `business-panel-plan.md`, both built.

A paying business gets the same buyer questions re-asked on all four assistants on a
schedule, a visibility score it can follow over time, who is cited instead, and an email
when something changes. The free snapshot, the $100 Pulse report, and the $500 fix stay
as they are.

---

## 1. What already exists

The spec was written without seeing the code. About half of its MVP is already here,
built for Pulse:

| Spec asks for | Already in the code |
|---|---|
| Accounts, tenant isolation | `user` with admin/customer roles; `business` (one per user) with silo tests |
| Business profile, domains, aliases | `business`: domain, `other_domains`, service, city, state; `business_brief` the client confirms |
| Versioned prompts and prompt sets | `business_panel`: versioned, Bill approves, one approved version per business; runs record the version |
| Job queue, leases, crash recovery | `aeo_run` is the queue: `FOR UPDATE SKIP LOCKED`, lease token, heartbeat, reclaim, retry with backoff |
| Provider adapters for all four | `panel/` (PHP): Perplexity, Gemini, ChatGPT, Claude with search, native citations, tokens, searches, cost |
| Raw answers and evidence | `aeo_result`: one row per question × assistant with answer, sources, rivals, cited, named, directory-only, rank, model, cost |
| Retry only the gaps, rate-limit pauses | `askPulseEngines` in `pulse-run.ts` |
| Spend controls | Daily caps per worker lane (`AEO_PAID_DAILY_CAP_USD`, default $150) checked before every claim |
| Stripe | Checkout, Stripe Tax, signed webhook, idempotent retries, automatic refund when a run can't start |
| Report and trend | `/account/reports/[id]`: per assistant, by question type, who is cited instead, trend against the last run, What to fix |
| Email | Mailtrap; report-ready emails with retry sweeps |

**Measured cost:** Primos Maternos on its own panel was 75 questions × 4 assistants = 300
answers for $12.35, so **about $0.04 per answer**. That matches the roadmap's planning number.

**Dormant code:** the original analytics product's tables (`organization`, `membership`,
`metric_*`, `ledger_*`, `insight`, `alert`, `alert_rule`, `recommendation`, `ai_query`)
are no longer used by any page. New BP2 tables avoid those names. Dropping the old tables
is a separate cleanup.

## 2. What we keep from the spec, change, and drop

**Keep:** schedules with one run per slot, a score with coverage and "not enough data",
trends only between comparable runs, competitor and citation counts that trace to
answers, subscriptions that Stripe confirms before access starts, a per-business spend
ceiling, and alerts with cooldowns.

**Change to fit the code:**

| Spec | Here |
|---|---|
| PHP portal + FastAPI + OpenAPI | Next.js pages, server actions, and route handlers. No public API until an agency or plugin needs one |
| MySQL, Celery, Redis queue, outbox | Postgres is already the queue. The scheduler inserts runs; the existing workers claim them |
| `prompts` / `prompt_versions` / `prompt_sets` | `business_panel` versions, plus a **baseline** flag on the questions monitoring re-asks |
| `monitoring_runs` / `monitoring_jobs` / `job_attempts` | `aeo_run` with a new `monitor` tier and a schedule slot; `aeo_result` per answer |
| `ai_mentions` / `ai_citations` | Columns on `aeo_result`, which already holds sources and rivals per answer |
| Reservation-based usage ledger | Cost is already recorded per answer and per run. Add a monthly ceiling per business, checked when a run is queued and when it is claimed |
| Staging, release gates | Production behind `BP_MONITOR` (off, admin, on); Stripe in test mode until launch |

**Drop or defer:**

- **Several businesses per account and Owner, Analyst, and Viewer roles.** These come with
  the agency plan (BP2-22). Until then a business has one login, as today.
- **Several samples per question.** One answer per question per assistant per run. With 25
  questions that's 100 answers a run, enough for the coverage rule.
- **The Accuracy component (A).** It needs facts checked against the brief. Add it as AVI v2.
- **PDF reports.** The account page is the report, and the summary email links to it. Add
  PDFs if a customer asks.
- **Idempotency-key table, operations grants, formal restore drill.** There are no
  customers yet. Before live subscriptions, do one check that the managed database backup
  restores.

## 3. Decisions for Bill

| # | Question | Proposed |
|---|---|---|
| D1 | Plans | **Monitor, $49/mo:** 25 baseline questions, four assistants, **monthly**, score, trend, competitors, citations, monthly email. **Professional, $99/mo:** the same questions **weekly**, plus alerts and a weekly email. $199 and Agency $299 stay off |
| D2 | Subscriptions and the $100 Pulse | **Side by side.** Monitoring re-asks the baseline 25 of the business's approved panel; the $100 Pulse report still asks the whole panel and writes What to fix. No bundle at launch |
| D3 | Getting a subscriber started | Same as Pulse: sign up, profile, confirm the brief, Bill approves the panel and marks the 25 baseline questions, then the first run starts. "Preparing your questions" covers the wait |
| D4 | Score | **AVI v1 = Mentions, Recommendations, Citations, Prominence**, the spec's weights rescaled to 100 without Accuracy: **0.33M + 0.28R + 0.22C + 0.17P** (rounded). Adding Accuracy later is v2 and starts a new baseline |
| D5 | Recommendation detection | A cheap Claude pass over each answer after the run: does it recommend the business, and in what position? Estimated well under $0.50 a run; measure in M2 |
| D6 | Assistant code | **Keep the PHP panel.** It works and is tested; a TypeScript rewrite buys customers nothing. Small additions only (provider request ID, search mode) |
| D7 | Run day and time | The business's time zone, Monday 6 a.m. by default (weekly) or the 1st (monthly). Missed slots: run the latest one, skip the rest |
| D8 | Cancellation | Monitoring stops at the end of the paid period. History and paid Pulse reports stay. No grace period on failed payments at launch: monitoring pauses until it's paid |
| D9 | Beta | Start weekly runs on the five own businesses (Primos Maternos, MuniHub, Identity Co-Analyst, AtlanticWatch, Saxon Enterprises) as soon as M1 ships, free, so eight weeks of data exist by launch. No customer login needed: the admin adds each one with Dashboard > Pulse > Add business and confirms its brief (`business.user_id` is null for these) |

**Unit economics at $0.04 an answer** (100 answers a run; Stripe 2.9% + $0.30):

| Plan | Runs a month | AI spend | Stripe | Left before labor and hosting |
|---|---:|---:|---:|---:|
| Monitor $49 | 1 | about $4 | $1.72 | about $43 (88%) |
| Professional $99 | about 4.3 | about $18 | $3.17 | about $78 (79%) |

Proposed ceiling per business: $10 a month on Monitor and $30 a month on Professional.
A run that would cross the ceiling waits for the next period, and Bill is emailed.

## 4. Data model changes

All additive. One migration per milestone; back up the database before each.

| Change | Fields | Milestone |
|---|---|---|
| `business_panel.questions[]` | add `baseline: boolean` | M1 |
| `aeo_run_tier` enum | add `monitor` | M1 |
| `aeo_run` | add `schedule_id`, `slot_at`; unique `(schedule_id, slot_at)` | M1 |
| **`monitor_schedule`** (new) | `business_id` (unique), `plan`, `cadence` (weekly or monthly), `timezone`, `weekday`/`month_day`, `local_time`, `next_due_at`, `enabled`, `paused_reason`, `monthly_cap_usd` | M1 |
| `aeo_result` | add `recommended`, `rec_position`, `extractor_version`, `provider_request_id`, `search_mode` | M2 |
| **`visibility_score`** (new) | `run_id`, `business_id`, `slice` (overall, `engine:claude`, `category:cost`, …), `score_version`, `cohort_key`, `components` (jsonb), `score` (null when not enough data), `usable`, `planned`; unique `(run_id, slice, score_version)` | M2 |
| **`business_competitor`** (new) | `business_id`, `host`, `status` (suggested, confirmed, dismissed), `first_seen_run_id`; unique `(business_id, host)` | M3 |
| **`subscription`** (new) | `business_id`, `stripe_customer_id`, `stripe_subscription_id` (unique), `plan`, `status`, `current_period_end`, `cancel_at_period_end`, `reconciled_at` | M4 |
| **`stripe_event`** (new) | `event_id` (unique), `type`, `processed_at`, `error` | M4 |
| **`monitor_alert`** (new) | `business_id`, `run_id`, `kind`, `dedupe_key` (unique), `details` (jsonb), `emailed_at` | M5 |

**Cohort key** (what makes two runs comparable): the business panel version, the sorted
baseline questions, the assistants and their models, and the score version. Trends and
alerts compare only runs with the same key. A change starts a new baseline, marked on the
chart.

## 5. Milestones

Each one ships to production behind `BP_MONITOR` and is checked before the next starts. At
the end of each, Bill is told whether to run `./update.sh` now and what to check.

| # | Milestone | What's built | Done when | Effort |
|---|---|---|---|---|
| **M1** | **Schedules and monitor runs** | `monitor_schedule`; baseline flags on the panel review page; the scheduler in the snapshot worker (due schedules → one run per slot, missed slots skipped and logged); `monitor` runs claimed by the Pulse worker; monthly ceiling per business; admin page to turn schedules on | Weekly runs start for the five beta businesses; a repeated scheduler pass or restart creates no duplicate run | 2–3 days |
| **M2** | **Evidence and AVI v1** | Recommendation pass after each monitor run; `visibility_score` for overall, per assistant, and per question type; cohort key; "not enough data" below 70% usable answers or under 10; backfill the beta runs | Scores match a hand-checked run; changing a model or the panel version shows a new baseline instead of a jump | 2–3 days |
| **M3** | **Customer dashboard** | `/account/visibility`: score trend (Recharts, with a table), filters by assistant and date range, competitors (rival hosts by recommendation and citation counts, with dismiss), cited sources by domain, each count linking to the answers behind it; the same view for Bill | A beta business's numbers trace back to answers; empty, running, partial, and not-enough-data states each read clearly | 3 days |
| **M4** | **Subscriptions** | Stripe products and prices in test mode; subscription Checkout from `/account`; billing portal; webhook for `customer.subscription.*`, `invoice.paid`, `invoice.payment_failed`, stored in `stripe_event` and reconciled from Stripe; the schedule turns on only for an active subscription and pauses on failure or at period end | A test card subscribes, runs start, cancel stops them at period end, history stays; duplicate and out-of-order webhooks end in the same state | 2–3 days |
| **M5** | **Emails and alerts** | After each run: Monitor monthly or Professional weekly summary email (score, change, top competitor, link); Professional alerts for a comparable move of 10 points or more and for a new competitor in several answers; cooldown per alert type; unsubscribe from summaries | Re-processing a run sends nothing twice; a cohort change never triggers a movement alert | 2 days |
| **M6** | **Launch** | Methodology page (sampled API answers, not what every user sees); `/pulse` and pricing copy, cost guide, `llms.txt`, and terms updated for subscriptions; admin MRR and AI spend per business; backup restore checked | Bill approves the copy and plan limits, then switches `BP_MONITOR=on` and the live Stripe prices | 1–2 days |

**As built (M1, December 14):** migration 0031 adds `monitor_schedule`, the `monitor` run
tier, and `aeo_run.schedule_id`, `slot_at`, and `question_filter`. Monitor boxes on the
panel review page mark the baseline questions; changing only those saves the approved
version in place. The Monitoring card on `/dashboard/pulse/[business]` sets the plan,
weekly or monthly slot, time zone, and monthly ceiling, and has Run now. The snapshot
worker queues due slots (latest slot only, missed ones counted in the note); the Pulse
worker asks them on all four assistants, with no What to fix. The ceiling is checked when
a run is queued (spent plus about $0.05 an answer) and again when it's claimed; Bill is
emailed when a slot is held back. A monitor run never blocks a Pulse purchase. Everything
is hidden until `BP_MONITOR=admin`.

**As built (M2, December 14):** migration 0032 adds `run_analysis` (one job per monitor
run), `visibility_score`, and `recommended`, `rec_stance`, `rec_position`, `rec_excerpt`,
and `extractor_version` on `aeo_result`. After a monitor run, the Pulse worker asks Claude
Haiku 5.5 (`AEO_RECOMMEND_MODEL`) about each answer: recommended, positive, neutral,
negative, or absent, its place among the providers named, and a quote. A quote that isn't
in the stored answer makes the answer count as absent. Measured cost is about $0.0001 an
answer, about a cent a run, and it counts toward the monthly ceiling. Scores are stored
for the overall run, each assistant, and each question type. Each assistant counts
equally, and a slice needs 10 usable answers and 70% of those planned, or it shows "Not
enough data". The cohort key hashes the panel version, the monitored questions, each
assistant's model, and the extractor and score versions; the Monitoring card shows the
change from the last run with the same key and marks a new baseline. Finished monitor
runs without scores are picked up by the snapshot worker's sweep. Provider request IDs
and search mode (BP2-06) need a change to the PHP panel and are left for later.

**As built (M3, December 23):** migration 0034 adds `business_competitor` and
`aeo_result.rec_rivals`. `/account/visibility` shows the score, its trend with a table,
and, for any check, results by assistant and question type, competitors, and the sites
answers link to. Every count opens `/account/visibility/answers` with the filter that
counted it. Admins see the same dashboard for any business from its Monitoring card. The
customer page is open to admins only until `BP_MONITOR=on`. The answer check
(`rec-v2`) now also labels each competitor the answer names as an option, a source, or
warned against; a competitor counts as recommended only as an option whose name is in the
answer. Competitors are matched by website, so one recommended without its site among the
answer's sources isn't counted. `business_competitor` holds only the sites someone removed
or put back; `first_seen_run_id` is left for M5.
**Citations count only answers that link to the site,** in monitoring and, from later on
December 23, in new Pulse reports and snapshots. Until then the panel's `own_cited` also
counted a site that only came up in the assistant's search. All 9 citations on record from
Claude were unlinked; every one from the other assistants was linked. No monitor runs
existed yet, so no baseline changed. Past Pulse reports keep their numbers; a new report's
trend recounts the previous one by the new rule.
**Claude's missing links were mostly our setup.** Its search tool filtered results with code
first, which dropped citations from many answers. From December 23 the panel turns that
off (`allowed_callers: direct`): 8 of 8 searched answers had citations, against 4 of 9
before. Claude's counts from earlier runs are too low to compare with later ones.

**Total:** about two to three weeks of build, then the beta keeps running.

**Order notes.** M1 goes first so the beta collects data while the rest is built. M4
doesn't depend on M2 or M3 and can move earlier. Nothing is offered to the public until M6.

## 6. After launch

These follow the roadmap and live in `docs/PROJECTS.md`: competitor discovery and
benchmarks (BP2-19), citation gaps (BP2-20), the recommendation engine with matched
retests (BP2-21), the agency plan with several businesses, roles, and white-label
reports (BP2-22), the WordPress plugin (BP2-23), and AVI v2 with Accuracy and PDF reports.

## 7. Copy rules that change at launch

The current claims rules say Pulse has no subscription and that Monitor at $49 must not
be offered. M6 changes both. Until Bill switches `BP_MONITOR=on`, nothing public
mentions subscriptions. Every new page keeps the existing limits: no claims about Google
rank, site health, listings, or Google AI Overviews, and scores are described as sampled
answers from the assistants' APIs.
