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
  "outbox", "leases", or "Celery Beat", use Postgres rows claimed by the existing workers;
  the snapshot worker can run the scheduler.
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

Phase 1 is planned in the [build plan](bp2/bp2-build-plan.md) (BP2-01) as milestones
M1 to M6. The backlog projects map onto them below; some are deferred or dropped there.

| ID | Project | Backlog tickets | Build plan | Status |
|---|---|---|---|---|
| BP2-01 | Reconcile the spec with the code: tables, reuse, what's dropped | MVP-01 | [Build plan](bp2/bp2-build-plan.md) | Approved December 14 |
| BP2-02 | Several businesses per account; Owner, Analyst, and Viewer roles | MVP-03, 04, 06 | Deferred to the agency plan (BP2-22) | Deferred |
| BP2-03 | Baseline questions in the business panel | MVP-07 | M1 | Built December 14 |
| BP2-04 | Weekly or monthly schedules, one run per slot | MVP-08, 09 | M1 | Built December 14 |
| BP2-05 | Monthly spend ceiling per business | MVP-11, 14 | M1 | Built December 14 |
| BP2-06 | Provider request ID and search mode on each answer | MVP-12, 13 | M2 (the rest exists) | Deferred: needs a PHP panel change |
| BP2-07 | Plan configuration: Monitor $49, Professional $99 | MVP-15 | M1 limits, M4 prices | Limits built; prices in M4 |
| BP2-08 | Recommendation detection on stored answers | MVP-16 | M2 | Built December 14 |
| BP2-09 | AVI v1, coverage, cohort-matched trends | MVP-17 | M2 | Built December 14 |
| BP2-10 | Read endpoints | MVP-18 | Server-side reads in M3; no public API | Built December 23 |
| BP2-11 | Eight-week beta on the five own businesses | MVP-19, 20 | Starts at M1; methodology page in M6 | Ready to start (needs `BP_MONITOR=admin`) |
| BP2-12 | Customer dashboard with evidence drill-down | MVP-21 | M3 | Built December 23 |
| BP2-13 | Stripe subscriptions | MVP-22, 23, 24 | M4 | Not started |
| BP2-14 | Admin MRR and AI spend per business | MVP-25 | M6 | Not started |
| BP2-15 | Monthly PDF report | MVP-26 | Deferred; the account page is the report | Deferred |
| BP2-16 | Summary emails and alerts | MVP-27 | M5 | Not started |
| BP2-17 | Operations alerts and backup restore check | MVP-28 | M6 (restore check) | Not started |
| BP2-18 | Launch on production | MVP-29 to 33 | M6 | Not started |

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
