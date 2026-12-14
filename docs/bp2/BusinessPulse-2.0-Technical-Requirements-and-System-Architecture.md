# BusinessPulse 2.0 Technical Requirements and System Architecture

**Status:** Proposed for engineering review  
**Source:** BusinessPulse Platform Development Roadmap and Recurring Revenue Plan  
**Audience:** Product owner, engineering, QA, and operations

## 1. Product objective and scope

BusinessPulse 2.0 adds paid, recurring AI visibility monitoring to the existing assessment workflow. A customer registers a business, selects a set of buyer questions, and receives periodic evidence showing whether AI answers mention, recommend, or cite the business and its competitors. Monitoring results remain available as a history the customer can use to evaluate changes over time.

The 90-day commercial MVP includes business profiles, versioned buyer questions, scheduled monitoring, historical visibility scores, basic competitor and citation evidence, a customer dashboard, email reports and alerts, and Stripe subscriptions. New subscriptions can enter a controlled release at day 90 if the release checks pass. More detailed competitive analysis, optimization workflows, agency administration, and the WordPress integration follow in days 91–180.

Preserve the existing free snapshot, $100 comprehensive audit, and $500 remediation workflow. Keep the present customer-facing entry points during rollout. The first sprint must verify the existing assessment engine, authentication, database, deployment, and one-time purchase flows before selecting integration seams. This specification proposes service contracts and a target schema. It does not depend on an inventory of the current codebase.

### Customer roles

| Role | Permissions |
|---|---|
| Owner | Manage the account, memberships, businesses, monitoring, and reports. Manage subscription purchases and billing. |
| Analyst | Manage assigned business profiles, prompts, and monitoring. View evidence and generate reports for assigned businesses. |
| Viewer | Read dashboard data and download reports for assigned businesses. |
| Operations | Support and operate the service with separate credentials. Any customer-data access requires a scoped grant, recorded reason, and audit entry. |

An account is the tenant and billing boundary. A business is the monitored entity. Support multiple businesses in the data model from day one. Limit customer-facing seats and business count according to the enabled plan.

## 2. System architecture

```mermaid
flowchart LR
    User[Customer browser] --> Edge[HTTPS reverse proxy]
    Stripe[Stripe Checkout and Billing] -->|Signed webhooks| Edge
    Edge --> Portal[Existing PHP portal and Chart.js]
    Edge -->|Billing webhooks| API[Python FastAPI]
    Portal -->|Authenticated account context| API
    API --> DB[(MySQL and transactional outbox)]
    Beat[Celery Beat] --> Dispatcher[Scheduler and outbox dispatcher]
    Dispatcher <--> DB
    Dispatcher --> Queue[(Redis task queues)]
    Queue --> Workers[Celery workers]
    Workers --> DB
    Workers --> Providers[AI provider APIs]
    Workers --> Reports[(Private report storage)]
    Workers --> Mail[Transactional email]
    API --> Reports
    API -->|Hosted checkout and portal sessions| Stripe
    Workers -->|Subscription reconciliation| Stripe
```

| Component | Responsibilities and design |
|---|---|
| Existing PHP portal | Retain login and customer-facing entry points where practical. Server-side calls to FastAPI carry a short-lived, authenticated identity assertion. Route data and commands through FastAPI. Render charts with Chart.js from stored aggregates. |
| FastAPI application | Use a modular Python service for accounts, monitoring configuration, job submission, read APIs, reports, and billing. Recheck role, business access, and entitlement on every request. Publish an OpenAPI contract. |
| MySQL with InnoDB | Maintain tenant records, schedules, results, entitlements, usage, and the transactional outbox. Confirm the actual MySQL or MariaDB version before migrations and verify the locking and indexing features used. |
| Celery Beat and dispatcher | Find due schedules, create runs, and relay durable outbox rows to Redis. Use one active schedule tick with database uniqueness to protect against overlapping ticks and failover. |
| Celery workers | Separate provider calls, analysis and aggregation, reports, and billing reconciliation into queues with independent limits. Extend the existing assessment engine through an adapter if the first-sprint review confirms it can be shared. |
| Redis | Hold task delivery and short-lived rate limits or cache values. Keep authoritative run and task state in MySQL so lost messages can be recovered. |
| Infrastructure | Deploy behind HTTPS using Docker Compose on the existing Ubuntu/Linode environment if it meets the operating requirements. Use private networking for MySQL and Redis, private report storage, separate staging credentials, and structured logs and error monitoring. |

For dispatcher claims, use short transactions and row locking. `FOR UPDATE SKIP LOCKED` is an option for the queue-like outbox on a compatible engine. Keep network calls outside database transactions. [MySQL locking reads](https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html)

## 3. Data model and storage

Use globally unique internal primary keys and opaque public IDs for customer-facing resources. Tenant-owned rows carry `account_id`. Business-owned rows also carry `business_id`. Create unique composite parent keys such as `(account_id, id)` on businesses and `(account_id, business_id, id)` on business-owned parents. Reference those keys from children to prevent cross-account or cross-business relationships in storage. Authorization must also scope every read and mutation. Store times in UTC, retain IANA time zone names for scheduling and display, and use `utf8mb4`. Store customer charges in integer minor units and usage estimates as fixed-precision decimals with currency and rate version.

### Accounts, configuration, and work tracking

| Table | Required fields and constraints |
|---|---|
| `accounts` | `id`, `public_id`, `name`, `status`, `timezone`, timestamps. The account persists if its subscription ends. |
| `users`, `account_memberships`, `business_access` | Link an existing authenticated subject to a user. Use unique memberships by `(account_id, user_id)` and unique explicit business grants by `(account_id, business_id, user_id)`. Owners have account-wide access. Membership revocation invalidates authorization for subsequent requests. |
| `businesses`, `business_domains`, `competitors` | Record name, industry, market, locale, status, normalized domains and aliases with verification state. Competitors can be suggested, confirmed, merged, or dismissed. Keep canonical entities stable across alias changes. |
| `prompts`, `prompt_versions`, `prompt_sets`, `prompt_set_items` | Store business, logical prompt, revision, immutable text, locale, market, intent, baseline/discovery type, active status and a positive weight. Each published set version references exact prompt versions and weights. Archive prompts without removing historical references. |
| `ai_providers`, `provider_configs` | Store provider identifiers and versioned model, search configuration, rate keys and availability. Keep API credentials in secret storage. |
| `monitoring_schedules` | Store account, business, prompt set, provider set, recurrence, local time zone, `next_due_at`, samples per cell, and enabled status. Index `(enabled, next_due_at)` for scheduling. |
| `monitoring_runs` | Store account, business, schedule, nominal slot, trigger type, snapshot of prompt and provider versions, cost estimate, counts, status, timestamps, and completion deadline. Unique scheduled identity `(account_id, schedule_id, nominal_slot_at)`. Manual triggers use a separate idempotent request record. Index `(account_id, business_id, nominal_slot_at, id)`. |
| `monitoring_jobs`, `job_attempts` | Unique logical job `(run_id, prompt_version_id, provider_config_id, sample_index)`. Store job status, lease token and expiry, attempt count, and last safe error. Each attempt records a unique call ID, claim time, request disposition, and provider request ID when available. Index job state with lease expiry for recovery. |
| `outbox_events`, `api_idempotency` | Outbox stores topic, stable event key, payload reference, next attempt and status. Index pending deliveries by due time. API idempotency is scoped by account, actor, operation and key. Store a request hash and response reference or pending status. |

### Evidence, billing, and customer outputs

| Table | Required fields and constraints |
|---|---|
| `ai_responses`, `analysis_results` | Keep one accepted raw response per logical job with actual model, search mode, provider request ID, run timestamp, payload or private object reference, and response checksum. Analysis results reference raw response and extractor version with a unique pair, quality flags, and status. |
| `ai_mentions`, `ai_citations` | Store deduplicated entity evidence, mention type, recommendation flags, prominence, excerpts and normalized source URLs. Preserve the original citation URL and distinguish provider-attributed links from links found only in answer text. Scope detail and aggregates to the account and business. |
| `visibility_scores` | Store cohort, slice, scoring and extraction versions, expected/successful/scored sample counts, coverage, component values, score, and publication revision. Unique `(run_id, slice_key, score_version, revision)`. Include provider and market keys in dimensions used for reads. |
| `plan_versions`, `billing_customers`, `subscriptions` | Map plan codes and versions to environment-specific allowlisted Stripe Price IDs and entitlement limits. Map Stripe customer uniquely to one local account per environment. Store Stripe subscription ID, status, period boundaries, cancellation state, and reconciliation timestamp. Preserve historical periods. |
| `stripe_events`, `billing_checkout_requests` | Store verified events by environment and event ID with processing state and timestamps. Use a durable checkout record and a lock per account to control concurrent subscription creation. |
| `usage_ledger`, `usage_budgets` | Record reservation and settlement for each attempt, including test or extraction, rate version, reported units, estimated amount and reconciled amount when known. Uniquely key charges to call IDs and event type. Index usage by account and billing period. Budget rows store usage and spend limits with reserved and consumed totals. |
| `reports`, `alerts`, `delivery_attempts` | Persist report artifact key, checksum, version, data cut-off and coverage. Dedupe alert events by business, type, and triggering evidence. Dedupe deliveries by event or report, channel, and recipient. Record delivery results separately. |
| `audit_events` | Record account, actor, action, resource, timestamp, and request ID for membership, configuration, billing and data access changes. Avoid storing raw secrets or checkout payloads in audit logs. |
| `website_audits`, `recommendations`, `remediation_tasks` | Reuse or map existing website assessments. Later versions link prioritized recommendations to supporting evidence, record human approval and implementation, then link a comparable retest. |

Create indexes for timeline reads, scoped evidence drill-down, and run/attempt recovery. Use version-controlled migrations with tenant-qualified foreign keys. Backfill verified mappings in batches and compare counts before enabling access. Historical one-time snapshots can display in a separate view. Include them in a trend only when compatible sample and methodology data are present.

## 4. Monitoring services and data flow

1. **Schedule.** Resolve local recurrence in the business's time zone and store a nominal UTC slot. Use the next valid local time for a skipped clock time and the first occurrence of a repeated clock time. On restart, catch up at most one missed slot per schedule and record any skipped slots. Use one run per configured slot regardless of scheduler redelivery.
2. **Plan.** Snapshot the prompt set, provider configurations, sample counts, profile facts and entitlement. Compute the intended number of tests as prompt count × provider count × repeats. Validate configuration and estimate cost before queuing. In one database transaction create the run, create its logical jobs, and write the corresponding outbox records. Monitoring caps are enforced again when work starts.
3. **Dispatch and claim.** The dispatcher publishes work using the persisted job ID. A worker claims a job under a short database transaction with a lease token. Redelivery of completed work exits without another outbound call. Lease recovery requires matching the active attempt or marking an interrupted external call as uncertain.
4. **Call providers.** Implement one adapter each for OpenAI, Anthropic, Google Gemini and Perplexity. Enable providers per configuration only after staging verifies the chosen model, search behavior, citations, and usage fields. Adapters accept versioned prompt text, locale, market, model/search settings, and client timeouts. Normalize answer text, native citations, usage, actual model, provider request ID, and error class. Keep the raw result alongside normalized fields. Retain no provider-specific response assumptions in the dashboard.
5. **Control cost and recover.** Atomically reserve quota and estimated cost for each billable provider or extraction call before sending it, including retries. Settle known usage against the rate snapshot. Keep an uncertain call reserved or conservatively estimated until reconciliation. Use bounded backoff with jitter for explicitly retriable failures, honor provider retry delay where provided, and enforce both run deadlines and per-provider concurrency. Retry ambiguous paid requests only with supported provider idempotency or confirmed non-execution. Recovering an uncertain outcome can leave the sample missing. Record blocked-by-quota and disabled-provider outcomes explicitly.
6. **Extract evidence.** Validate extracted entities, excerpts and citations against stored output. Store recommendation and mention separately. Treat prompt text, model output and fetched content as untrusted data. An extraction failure can be retried or reprocessed independently from the provider call.
7. **Publish.** Close a run when all jobs are terminal or the deadline marks remaining work missing. Write a single publication revision and report/alert events atomically. Preserve partial coverage and use saved evidence for reprocessing. An explicitly approved reprocessing run produces a new analysis revision and keeps the prior publication available for audit.

Run lifecycle: `queued → running → complete | partial | failed | canceled`. Mark a run complete only if all intended samples produced usable analysis. Use `partial` when some samples are usable and `failed` when none are usable. Report budget pauses and cancellations to the dashboard with safe reasons. Keep queued work cancelable and recheck account status before any new outbound request. Use a watchdog to redrive unpublished outbox entries, recover stalled jobs, and finalize expired runs. Count scheduling, provider, extraction and notification retries separately.

## 5. AI Visibility Index and evidence

For each comparable set, compute 0–100 component scores and apply the roadmap weights. Store inputs, scoring method, effective versions and coverage with the published value.

`AVI = 0.30M + 0.25R + 0.20C + 0.15P + 0.10A`

| Component | Proposed implementation for the MVP |
|---|---|
| `M` — Mentions | Percentage of usable samples with a verified brand match. Resolve aliases to the monitored business and avoid substring-only matches. |
| `R` — Recommendations | Percentage of usable samples explicitly recommending the business in response to the buyer question. Keep neutral mentions separate. |
| `C` — Citations | Percentage of usable samples with a provider-attributed citation to a verified business domain or an independently verified listing for that business. Treat other source links as discovery evidence. |
| `P` — Prominence | Average per-sample score of 100 for a first listed recommendation, 60 for positions 2–3, 30 for a later or unranked positive mention, and 0 when absent. |
| `A` — Accuracy | Average per-sample verified-fact score. Evaluate verifiable facts against the run's profile snapshot. A sample with no verifiable business fact contributes 0 to observed accurate coverage. Preserve wrong and unknown counts separately in diagnostics. |

Use equal weights across the initial baseline questions unless a published prompt set defines custom weights. In a prompt-by-provider cell, average the usable repeats, then use the configured prompt weights and equal provider weights for the planned slice. Record the intended cells and sample counts so changes in sampling are visible. Initial publication targets are at least 70% usable planned samples and at least 10 usable samples in an overall period. Subgroup views show availability and their own coverage. Use `insufficient_data` with a null score when a slice misses its configured threshold. Distinguish a valid result of zero from missing data.

Only display trends and trigger movement alerts on comparable cohorts. Compare the same prompt-set versions, market, expected sample allocation, extraction and score versions, and provider model/search configurations. If an expected provider or prompt drops out, label reduced coverage and use an explicitly matched subset for any delta. Discovery prompts run in their own cohort. Mark methodology changes and start a new baseline or recompute both comparison periods from stored evidence. API observations reflect sampled responses under the configured method. Describe the sample window and counts on dashboards and reports.

For basic competitor monitoring, show recommendation and mention counts for confirmed or suggested entities, with representative evidence. Define recommendation share as an entity's deduplicated sample-recommendation occurrences divided by all tracked entities' occurrences in the same slice. Use the number of usable samples when reporting a single business's recommendation rate. Show denominators and include an `Other` group when tracked entities are omitted from a chart. For citations, aggregate normalized domains by count of distinct usable samples and link to the original provider-attributed evidence.

## 6. API contract

Use JSON under `/api/v1`, with opaque resource IDs and RFC 3339 timestamps. FastAPI derives account context from the authenticated request and checks membership and business access. The paths below are relative to `/api/v1`. `:id` denotes a path parameter. The portal may select an account for users with memberships in multiple accounts. Every selected account is checked server-side.

| Method and resource | Purpose and expected response |
|---|---|
| `GET /me` | Return the actor, account memberships, and active account permissions. |
| `GET /businesses` · `POST /businesses` | List accessible businesses, or create one with name, primary domain, industry, locale and market. Creates return `201`. Check plan and role before creating. |
| `GET /businesses/:id` · `PATCH /businesses/:id` | Read or update the profile. Patches use `If-Match` to prevent lost edits. |
| `GET /businesses/:id/prompts` · `POST /businesses/:id/prompts` | List logical prompts and register one with buyer intent, prompt type, market and weight. |
| `PATCH /prompts/:id` · `POST /businesses/:id/prompt-sets` | Create a new immutable prompt revision or publish a versioned set. Editing a prompt does not modify an existing set or change its schedule. |
| `GET /businesses/:id/schedule` · `PUT /businesses/:id/schedule` | Read or atomically replace enabled state, prompt-set ID, provider IDs, local recurrence and repeats. Return the next due time and estimate. Check entitlements before enabling. |
| `GET /businesses/:id/runs` · `POST /businesses/:id/runs` | List run summaries or enqueue a manual run using the saved schedule configuration. Returns `202` with the run ID and status URL on queueing. |
| `GET /runs/:id` · `GET /runs/:id/evidence` | Return run state and coverage, or page through redacted source evidence. Allow filters for provider, prompt and evidence type. |
| `GET /businesses/:id/visibility` | Return slices and deltas for `from`, `to`, `market`, `provider`, and `cohort`. Include baseline, score version, coverage and comparison validity fields. |
| `GET /businesses/:id/competitors` · `GET /businesses/:id/citations` | Return evidence-backed counts and sources for matching filters. |
| `GET /businesses/:id/reports` · `POST /businesses/:id/reports` | List reports and request an entitled report. Generation returns `202`. |
| `GET /reports/:id` · `GET /reports/:id/download` | Return generation status or issue a short-lived download URL after checking access. Return `409` when the file is not ready. |
| `GET /businesses/:id/alerts` · `PUT /businesses/:id/notification-preferences` | List scoped alerts and set recipient/channel preferences. Preferences cannot enroll a user who lacks business access. |
| `GET /billing/entitlements` | Return effective features, caps, usage, and next reset. |
| `POST /billing/checkout` · `POST /billing/portal` | Owner-only creation of hosted Stripe URLs. The server selects the Stripe customer and price from verified account and plan data. |
| `POST /webhooks/stripe` | Public HTTPS webhook endpoint authenticated with the Stripe signature. Return `2xx` after durable intake. Keep internal API/session authentication off this route. |

Collection reads use stable cursor pagination, default 25 items and maximum 100. Validate all writes and clamp report date ranges to an authorized interval. Use `401` for missing or invalid sign-in, `403` for insufficient role or feature access, `404` for an absent or out-of-scope resource, `409` for state or idempotency conflicts, `412` for stale preconditions, `422` for invalid fields, and `429` for temporary rate or quota limits. Include a request ID, error code, safe message and field-level details where useful. Use `Retry-After` where the next eligible time is known.

Require `Idempotency-Key` for manual runs, report generation and checkout. Identical replays return the same resource or operation status. Reuse with another payload returns `409`. Keep operation IDs and request hashes sufficient for reconciliation even when a provider session expires. The request below is illustrative.

```http
POST /api/v1/businesses/biz_example/runs HTTP/1.1
Idempotency-Key: 6302be72-287f-48bc-99bd-299cfcf9eecb
Content-Type: application/json

{}
```

```json
{
  "id": "run_example",
  "status": "queued",
  "status_url": "/api/v1/runs/run_example",
  "planned_samples": 80
}
```

## 7. Dashboard, reports, and alerts

| View or workflow | MVP requirement |
|---|---|
| Setup | Validate business profile and normalized domains. Show provider availability, schedule, next run, and estimated test volume before activation. Separate prompts intended for comparisons from discovery prompts. |
| Overview | Business/date/provider filters, score and comparable change, trend chart with table equivalent, completeness and methodology indicators, last completed run and next scheduled run. Give queued, partial, empty and insufficient-data states distinct messages. |
| Evidence | Drill down from trend points and competitor or source lists to buyer question, provider/model, date, excerpt and cited links. Render model output as text. Display locale and effective sample count beside aggregates. |
| Reports | Generate monthly report snapshots with data cut-off, coverage, score components, leading competitor and citation observations, and methodology. Export PDF through ReportLab or reuse a verified existing renderer. Persist private artifacts and authorize each download. |
| Notifications | Queue entitled weekly executive summaries and event alerts for meaningful comparable movement, validated new competitors or citation opportunities. Show evidence, what changed, and a practical next step. Use provider- or tenant-specific quiet periods and configurable preferences. |
| Billing and usage | Show plan, status, limits, usage and payment issue state. Owners can open the billing portal. Explain quota pauses with the next eligible run or reset and a link to the affected schedule. |

Use a comparable score movement of at least 10 points as the initial configurable alert threshold. Require adequate coverage on both periods, deduplicate repeated changes, and apply a cooldown before sending another alert of the same type. Never send a visibility-change alert solely because providers, methodology, or data coverage changed. Write a durable notification record before submission and record the delivery provider ID. Use a provider idempotency feature where available. If delivery acknowledgement is ambiguous, look up delivery status or stop for reconciliation before sending again.

## 8. Stripe billing, entitlements, and usage

| Offer | Proposed price and launch behavior |
|---|---|
| Snapshot, Audit and Optimize | Free snapshot, $100 one-time report, and $500 one-time remediation. Keep these independent of monitoring subscription status. |
| Pulse Monitor | $49/month. Proposed entry tier with one business, core monitoring and monthly reports. |
| Pulse Professional | $99/month. Proposed weekly monitoring with competitor and citation history and alerts. |
| Advanced monitoring | $199/month planning scenario. Leave disabled at MVP unless limits and unit economics are validated. |
| Pulse Agency | $299/month planning scenario. Enable after multi-business administration and white-label access controls pass release checks. |

Model prices, business counts, prompt counts, provider counts, sample and frequency limits, permitted features and monthly usage caps as versioned plan configuration. The price points are planning assumptions. Approve actual prices, quotas, trial terms and portal behavior before public enrollment. The application enforces effective limits on writes, task claims and report requests. Begin with per-account entitlements and a shared spend ceiling for provider calls.

1. **Checkout.** An owner selects an enabled plan. The API resolves an allowlisted Stripe Price ID and reuses the account's verified Stripe customer. Persist the checkout operation before calling Stripe and reuse its stable idempotency key on supported retries. Serialize checkout creation per account and reconcile pending operations before opening another session. Prevent parallel subscriptions unless a future plan explicitly supports them. [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
2. **Event intake.** Verify the signature against the raw request body using the correct environment secret. Atomically persist the Stripe event and an outbox dispatch row keyed by environment and event ID. Process asynchronously. Handle subscription creation, updates and deletion, successful or failed invoices, and checkout completion for account/session linking. A browser redirect only shows that confirmation is pending. [Stripe webhooks](https://docs.stripe.com/webhooks) · [Stripe subscription events](https://docs.stripe.com/billing/subscriptions/webhooks)
3. **Reconcile.** Treat events as triggers to fetch the authoritative Stripe state. Verify existing customer and subscription mappings against the local account and configured prices. Serialize reconciliation per Stripe customer or use a fenced lease so a stale worker cannot overwrite a fresher snapshot. Keep invoice delivery effects keyed by invoice ID and event purpose. Run a daily reconciliation for recent or unresolved accounts. Alert operations on mapping mismatches, unexpected prices, or repeated failures.
4. **Apply access.** Enable monitoring for verified active or approved trial subscriptions. Keep an owner-visible payment notice in an approved `past_due` grace period, then pause billable monitoring while preserving historical read access. Default to no grace until policy is approved. Keep scheduled access through a paid period for cancellations set to end of period. When access ends, cancel queued billable jobs or block them at claim and leave existing results and independent one-time deliverables available according to retention rules. Handle reactivation without rebuilding history or running a backlog of paid jobs.
5. **Measure recurring revenue and cost.** Derive MRR from locally reconciled recurring subscription line items normalized to a month, excluding one-time services and sales tax. Track the reporting basis for discounts and the status of past-due accounts separately. ARR is MRR × 12. Report API and extraction costs separately from payment processing, infrastructure, and labor. Reconcile provider usage estimates to invoiced data where available.

At 100 customers, 20 questions, 4 providers, 1 sample and 4 weekly runs in a planning month, the system would issue 32,000 monitoring calls before retries or extraction. Use real calendar slots for enforcement and budget review. Billing and operations should be able to see estimated, reserved, settled and uncertain amounts by account and period. Provide per-provider and platform-wide pause controls for abnormal spend.

## 9. Security, data handling, and operations

- Reuse the established identity provider or portal authentication once verified. For a separate internal API, validate signed identity assertions for issuer, audience, expiry, and subject, then check current membership on each call. Use secure session cookies, CSRF protection for browser mutations, short-lived download links, and an owner-only billing authorization check.
- Scope SQL, report objects, queued work and cache keys to authorized account and business. Server-created jobs and reports are read back through tenant-qualified IDs. Use parameterized queries, least-privilege service credentials, and environment-specific secrets for Stripe, email and AI providers. Keep checkout card data hosted by Stripe.
- Keep input and output data untrusted. Escape or sanitize AI excerpts in the portal, reports and emails. Store public URLs for citation display and permit only safe web link schemes. If an existing audit or future crawler fetches customer-supplied URLs, restrict egress to permitted public web destinations. Recheck the resolved destination on redirects. Keep crawl work on a separate network boundary with request and response limits.
- Publish the data retention policy before launch. As a starting estimate for storage sizing, plan for 90 days of raw answers, 12 months of aggregates and 90 days of generated report files. Review provider terms and deletion requirements before adopting those limits. Document export and deletion for account data, jobs, artifacts and backups. Make expired evidence unavailable in drill-down while retaining approved aggregates.
- Record run IDs, job IDs, account IDs, request IDs and safe error classes in structured logs. Keep raw answers, secrets, payment details and private emails out of logs. Alert on schedule lag, worker backlog, failed and uncertain provider calls, incomplete coverage, spend spikes, Stripe reconciliation failures and report delivery problems.
- Proposed beta targets are 95% of scheduled runs starting within 15 minutes of their due slot and a 95th-percentile dashboard read time below 1 second for stored aggregates under the beta load. Take encrypted daily backups and run a timed restore and replay exercise in staging before launch. Use an initial recovery point target of 24 hours and recovery time target of 4 hours, then confirm both with the exercise.

## 10. Delivery roadmap and release checks

| Timing | Deliverables | Exit check |
|---|---|---|
| Days 1–30 · Foundation | Inventory the PHP app, authentication, assessment engine, database and payments. Create account and business records, immutable prompts, migrations, schedules and the task outbox. | Profile and prompt operations work in staging, tenant tests pass, and repeated scheduler ticks create one run for a slot. Verify existing assessment and purchase journeys. |
| Days 31–60 · Intelligence | Implement provider adapters, usage capture, evidence extraction, AVI v1, and historical comparison rules. Begin weekly beta runs when the monitoring path is reliable. | Verify search, citation and usage fields for each enabled provider in staging. Simulate rate limits, timeouts, duplicates and budget exhaustion without duplicate results or uncontrolled spending. |
| Days 61–90 · Commercial MVP | Ship dashboard, reports, alerts, Stripe checkout, billing portal and access enforcement behind staged enrollment. Show basic competitor and citation evidence. | Pass billing replay and tenant isolation tests. Verify the legacy offers end to end. Run a timed restore, reconcile sample usage against provider data, and sign off on pilot plan limits and support procedures. |
| Days 91–120 · Competitive intelligence | Complete the eight-week beta where it extends beyond day 90. Add competitor discovery, source overlap and industry benchmarking views. | Publish methodology and comparison limits. Review cost per active account, answer quality and coverage before expanding enrollment. |
| Days 121–150 · Optimization | Collect evidence-backed recommendations, approved remediation tasks and matched retests. | Recommendations remain traceable to evidence. Retests show cohort comparability and any concurrent changes that may affect interpretation. |
| Days 151–180 · Expansion | Add agency client assignment and branding, multi-business reports and the WordPress integration. | Verify account and client isolation, white-label report permissions and explicit approval for website changes. Confirm agency plan unit economics. |

Run the beta across Primos Maternos, MuniHub, Identity Co-Analyst, Atlantic Watch, and Saxon Enterprises, subject to access and consent. Aim for at least eight weekly runs per business. Compare usable response coverage, verified entity matching, unit costs, report engagement, and anomaly frequency. Assess score usefulness and plan costs before opening broad public enrollment. A day-90 controlled release can proceed before the full beta concludes if the MVP exit checks pass.

### Development stories and acceptance criteria

| ID | User story | Acceptance criteria |
|---|---|---|
| BP-01 | As an owner, I can add a business and assign access. | A permitted analyst can view or update the business. A member from another account and an unassigned viewer cannot retrieve it by ID, through a report link, or through list filters. |
| BP-02 | As an analyst, I can publish and revise buyer questions. | A prompt edit creates a new revision. Previously scheduled and completed runs retain their original text, locale and weights. |
| BP-03 | As a customer, I receive monitoring at my selected local time. | Simulated duplicate scheduler ticks, service restart and a clock change produce the intended slots and at most one scheduled run per slot. |
| BP-04 | As an operator, I can recover jobs after duplicate delivery or provider errors. | A retried message cannot create a second accepted response. Timeouts with uncertain billing, rate limits, failed extraction and expired jobs appear in the appropriate state. |
| BP-05 | As an operator, I can enforce usage and spend limits. | When two workers race for the last available budget, one reservation succeeds. Retries reserve separately and abandoned reservations are reconciled. |
| BP-06 | As a customer, I can compare valid visibility trends. | A fixture produces the expected five components and score. A low-coverage result displays no overall score. A provider/model or prompt-set change suppresses the unmatched delta. |
| BP-07 | As a customer, I can see why a competitor or source appears. | Counts reconcile to stored samples. The view includes the question, provider, date, excerpt, and source or match evidence for each result. |
| BP-08 | As a customer, I can receive and download reports. | A failed mail send can recover without creating a new report. The artifact excludes unauthorized data and the download endpoint rejects a revoked grant. |
| BP-09 | As a customer, I receive alerts tied to evidence. | Repeated processing of the same event creates one logical alert. Mixed-cohort data and incomplete low-coverage data cannot generate a visibility-movement alert. |
| BP-10 | As an owner, I can subscribe and manage billing. | Checkout creates one subscription for concurrent clicks. Product access starts only after reconciliation. Out-of-order events, repeat delivery and unpaid states produce correct and stable entitlements. |
| BP-11 | As an owner, I can stop monitoring without losing existing data. | An effective cancellation blocks new billable calls, retains permitted past reports, and leaves the one-time audit or remediation flow available. Reactivation schedules the next entitled future slot. |
| BP-12 | As an operator, I can restore the service. | Staging restore verifies reprocessing of the outbox, recovery of job states, and repeated webhook ingestion without duplicate jobs or entitlement changes. |
| BP-13 | As an analyst, I can measure an approved remediation. | In the optimization phase, approvals and changes are logged with links to evidence. Results reference matched periods or show why a comparison is unavailable. |
| BP-14 | As an agency owner, I can manage multiple clients. | In the expansion phase, a client viewer only has access to assigned businesses and receives only their authorized, correctly branded reports. |

Run unit tests for score math, entity extraction fixtures, scheduling and entitlement policy. Run integration tests against MySQL, Redis, provider adapters with controlled fixtures, and Stripe's test environment. Exercise concurrent claims, rate limits, budget caps, restore and replay. Test end-to-end signup, setup, scheduled monitoring, report access, subscription change, cancellation and reactivation before production rollout. Apply additive migrations first and gate new writes behind feature controls. Keep a rollback procedure that disables new enrollment and dispatch while preserving legacy journeys and data already written.

### Decisions to close during implementation

| Decision | When to resolve |
|---|---|
| PHP identity integration, source database version, existing audit reuse, and migration mappings | During the first-sprint inventory, before building tenant migrations or production authentication. |
| Enabled providers/models, market settings, initial sample coverage, and AVI methodology | Before releasing a baseline score. Validate on a labeled set of raw responses and confirm provider usage estimates. |
| Customer plans, monthly caps, grace period, retention and product price IDs | Before accepting live subscriptions. Base limits on observed API costs, operational capacity and approved product terms. |
| Email provider, artifact storage, infrastructure capacity and support coverage | Before beta reporting and public launch. Confirm retention, restore and operational procedures in staging. |
