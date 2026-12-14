# BusinessPulse development project list

**Updated:** December 14, 2026 · for Bill Leonard

The working list of what to build next. Each project links to the plan it comes from.
Mark status here as work lands: **Not started**, **In progress**, **Built**, **Live**, or
**Dropped**.

## Current direction: BusinessPulse 2.0, continuous AI visibility monitoring

Move from one-time $100 Pulse runs to monthly subscriptions that re-test the same buyer
questions on a schedule, score them, track competitors and citations, and send reports and
alerts. The free snapshot, $100 Pulse report, and $500 fix stay as the front of the funnel.

**Sources** (copied in as written, December 14, 2026):

| Document | What it covers |
|---|---|
| [Platform roadmap](bp2/BusinessPulse-Platform-Development-Roadmap.md) | Modules, AVI score, pricing tiers, unit economics, 180-day roadmap |
| [Technical requirements](bp2/BusinessPulse-2.0-Technical-Requirements-and-System-Architecture.md) | Data model, run pipeline, API, billing, security, stories BP-01 to BP-14 |
| [90-day MVP backlog](bp2/BusinessPulse-2.0-90-Day-MVP-Backlog.md) | Tickets MVP-01 to MVP-33 in six sprints |
| [Marketing strategy](marketing/BusinessPulse-Marketing-Strategy.md) | Positioning, target industries, outreach, Visibility Index, agency program, Monmouth County pilot |

### How these documents map onto this codebase

The documents were written without seeing the code. Read them as requirements, not as the
architecture:

- **Stack.** They assume a PHP portal, Python FastAPI, MySQL, Celery, and Redis. The app is
  Next.js 16, Postgres with Drizzle, better-auth, and Valkey, with `worker` and
  `worker-pulse` claiming runs from Postgres. Build BP2 in this stack. Where the spec says
  "outbox", "leases", or "Celery Beat", use Postgres rows claimed by the existing workers
  plus a cron endpoint.
- **Already built** (from `pulse-plan.md` and `business-panel-plan.md`): sign-up and email
  verification, roles, one business per account with a data silo, per-business question
  panels, four-assistant runs on the server, private reports with trend and What to fix,
  one-time Stripe Checkout with a signed webhook, $500 fix requests, a paid daily spend
  cap, and revenue on `/dashboard/pulse`. BP2 projects extend these rather than replace them.
- **No staging.** There are no paying customers yet, so changes go straight to production.
  Every backlog step that says "in staging" means "on production, behind a switch". Keep
  new features off by default behind an env flag (as `BP_ALLOW_SIGNUP` does today), take a
  database backup before each migration, and keep Stripe subscriptions in test mode until
  launch. Revisit once the first customer signs up.

### Phase 1: subscription MVP

| ID | Project | Backlog tickets | What already exists | Status |
|---|---|---|---|---|
| BP2-01 | Reconcile the spec with the code: decide the tables, reuse points, and what's dropped | MVP-01 | This section | Not started |
| BP2-02 | Accounts with several businesses and Owner, Analyst, and Viewer roles | MVP-03, 04, 06 | Roles (A1); one business per account | Not started |
| BP2-03 | Versioned buyer questions and published question sets; baseline vs. discovery questions | MVP-07 | Business panels | Not started |
| BP2-04 | Weekly schedules per business in its time zone; one run per slot; recovery of stalled runs | MVP-08, 09 | Workers claim queued runs; cron endpoints | Not started |
| BP2-05 | Usage ledger, per-account and global spend limits, provider pause switch | MVP-11, 14 | `AEO_PAID_DAILY_CAP_USD` | Not started |
| BP2-06 | Store raw answers with citations, actual model, search mode, and cost for all four assistants | MVP-12, 13 | Four-assistant Pulse runs | Not started |
| BP2-07 | Plan configuration: Monitor $49 and Professional $99, with question, frequency, and spend limits | MVP-15 | `PULSE_PRICE_CENTS` | Not started |
| BP2-08 | Extract mentions, recommendations, competitors, and citations from stored answers | MVP-16 | Cited-or-not logic in `report.ts` | Not started |
| BP2-09 | AI Visibility Index (AVI) v1 with coverage, comparable trends, and "insufficient data" | MVP-17 | Report trend vs. last run | Not started |
| BP2-10 | Read endpoints for timeline, evidence, competitors, and citations | MVP-18 | | Not started |
| BP2-11 | Weekly monitoring of our own businesses (Primos Maternos, MuniHub, Identity Co-Analyst, AtlanticWatch, Saxon Enterprises) for 8 weeks; publish the methodology page | MVP-19, 20 | | Not started |
| BP2-12 | Customer dashboard: score trend, provider and date filters, evidence drill-down | MVP-21 | `/account/reports/[id]` | Not started |
| BP2-13 | Stripe subscriptions: Checkout, billing portal, webhook reconciliation, access on renew, fail, cancel, and reactivate | MVP-22, 23, 24 | One-time Checkout and webhook | Not started |
| BP2-14 | Internal MRR and spend summary per account | MVP-25 | Revenue on `/dashboard/pulse` | Not started |
| BP2-15 | Monthly PDF report with coverage and methodology | MVP-26 | | Not started |
| BP2-16 | Weekly summary emails and evidence-backed alerts with cooldowns | MVP-27 | Mailtrap email | Not started |
| BP2-17 | Operations: run lag, spend, and Stripe alerts; tested backup restore | MVP-28 | | Not started |
| BP2-18 | Launch check on production: end-to-end test, approve plan limits, switch subscriptions to live | MVP-29 to 33 | | Not started |

### Phase 2: after the MVP (roadmap days 91–180)

| ID | Project | Source | Status |
|---|---|---|---|
| BP2-19 | Competitor discovery, source overlap, industry benchmarks | Roadmap step 7; spec §10 | Not started |
| BP2-20 | Citation intelligence: sources AI cites that don't mention the business | Roadmap step 8 | Not started |
| BP2-21 | Optimization engine: evidence-backed recommendations, approved fixes, matched retests (BP-13) | Roadmap step 9 | Not started |
| BP2-22 | Agency portal: client businesses, white-label reports, $299 Agency plan (BP-14) | Roadmap §5; marketing §8 | Not started |
| BP2-23 | WordPress plugin: AI Visibility & AEO Analyzer, linked to BusinessPulse | Marketing §9; roadmap step 9 | Not started |

### Marketing projects that need development

| ID | Project | Source | Status |
|---|---|---|---|
| MKT-01 | Monmouth County AI Visibility Project: 100 businesses in 5 industries, report cards, outreach | Marketing "Where to start" | Not started |
| MKT-02 | Shareable AI Visibility Report Card from snapshot results | Marketing §4 | Not started (answer cards exist) |
| MKT-03 | Industry landing pages (`/industries/roofing`, `/hvac`, `/legal`, `/dental`, `/pool-and-spa`, and others) | Marketing §6 | Not started |
| MKT-04 | BusinessPulse AI Visibility Index pages with published methodology | Marketing §5 | Not started |
| MKT-05 | Outreach automation: prospect discovery, assessments, personalized email, follow-up, CAN-SPAM unsubscribe | Marketing §11 | Not started |
| MKT-06 | "AI Visibility Challenge" campaign landing page | Marketing §16 | Not started |

Non-development marketing work (LinkedIn schedule, workshops, budget) stays in the
[marketing strategy](marketing/BusinessPulse-Marketing-Strategy.md).

## Earlier plans

| Plan | Status |
|---|---|
| [AEO v1 build spec](aeo-build-spec.md) | Built; free snapshot is live |
| [Customer accounts](customer-accounts-plan.md) | A1 (roles) built; sign-up built under Pulse |
| [Monitor $49/month](monitor-tier-plan.md) | Replaced by Pulse; BP2 brings monthly monitoring back as a subscription |
| [Pulse $100 runs](pulse-plan.md) | Built November 9, 2026; launch switches are Bill's |
| [Business panels](business-panel-plan.md) | Built November 7, 2026 |
| [Analytics SaaS strategy](analytics_saas_strategy.md) | Original product concept |
| [Platform API metrics](platform_api_metrics.md) | Reference |
