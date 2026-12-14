# BusinessPulse

Dashboards, alerts, and AI insights for everyday business decisions — a
business-monitoring SaaS for small/mid-sized businesses.

> Connect your business data. Ask questions. Get alerts. Understand what
> changed. Know what to do next.

See the product strategy in [`docs/analytics_saas_strategy.md`](docs/analytics_saas_strategy.md) and what is being built next in [`docs/PROJECTS.md`](docs/PROJECTS.md).

## Stack

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript**, **Tailwind 4**
- **Postgres** via **Drizzle ORM** (managed: Linode Managed DB or Neon)
- **better-auth** — email+password, Argon2id hashing, secure session cookies
- **Redis/Valkey** (TCP) via **ioredis** — cache + rate-limit
- **Anthropic Claude** for the Ask / Insights layers (Stage 3+)
- **Mailtrap** for transactional/alert email (Stage 4)

Background work runs through `CRON_SECRET`-guarded endpoints (`/api/cron/sync`, `/api/cron/watch`) — there is no queue or worker process.

Hosting target: **Linode + Docker Compose**, app box kept stateless, with
managed Postgres and Redis off-box (scales horizontally behind a NodeBalancer).

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL, REDIS_URL, secrets

# Generate secrets:
#   openssl rand -base64 48   # BETTER_AUTH_SECRET
#   openssl rand -base64 32   # CONNECTOR_ENC_KEY

# Apply the schema to your Postgres:
npm run db:push               # or: npm run db:migrate (uses drizzle/ migrations)

# Provision the first user + organization (single-user MVP):
BP_SEED_EMAIL=you@example.com BP_SEED_PASSWORD='a-strong-passphrase' \
  BP_SEED_ORG='My Business' npm run seed

npm run dev                   # http://localhost:3000
```

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev / production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest unit tests |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate a SQL migration from the Drizzle schema |
| `npm run db:migrate` / `db:push` | Apply migrations / push schema to the DB |
| `npm run seed` | Provision the first user + org |
| `npm run sample` | Load sample metrics (dev) |
| `npm run dev:add-source` | Register an API source pointing at the built-in mock endpoint (dev) |
| `npm run dev:ask -- "your question"` | Run one grounded Ask against the real model using live DB data (needs `ANTHROPIC_API_KEY`) |
| `npm run dev:add-rules` | Seed demo alert rules for the first org (dev) |
| `npm run dev:ledger` | Load a sample chart of accounts + transactions (dev) |
| `npm run test:watch` | Jest in watch mode |
| `npm run clear:api-data` | Remove rows synced from API sources (dev) |

## Project layout

```
src/
  app/                 routes, incl. /api/cron/sync and /api/cron/watch
  components/          ui primitives + auth controls
  lib/
    auth.ts            better-auth server (Argon2id, secure cookies)
    auth-client.ts     better-auth React client
    session.ts         getSession / requireSession server guards
    db/                Drizzle client (lazy pool) + schema
    crypto.ts          AES-256-GCM for connector secrets at rest
    rate-limit.ts      Redis fixed-window limiter
    redis.ts           lazy ioredis client
    audit.ts           audit-log helper
    env.ts             centralized environment access
    org.ts / utils.ts  small shared helpers
    metrics/           metric queries, mutations, CSV import   (Stage 1)
    connectors/        API connector config, normalize, sync   (Stage 2)
    ai/                Ask + Actions — prompt, schema, model,
                       summarize, refs, recommend              (Stage 3, 5)
    watch/             alert rules, run, digest                (Stage 4)
    actions/           recommended-action run + store          (Stage 5)
    ledger/            chart of accounts, CSV import, metrics
                       bridge                                  (Financial Reports)
    reports/           P&L / balance sheet / cash / payroll     (Financial Reports)
    email/             Mailtrap provider
  proxy.ts             security headers (HSTS/CSP/…) + optimistic auth gate
drizzle/               generated SQL migrations
scripts/seed.ts        first-user provisioning
```

## Security baseline (Stage 0)

- Argon2id password hashing; httpOnly + `Secure` (prod) + SameSite=Lax session cookies.
- Security headers via `src/proxy.ts`: HSTS (prod), nonce-based CSP (prod) /
  relaxed CSP (dev), `X-Frame-Options: DENY`, `nosniff`, referrer + permissions policy.
- Connector credentials encrypted at rest (AES-256-GCM, `CONNECTOR_ENC_KEY`).
- Every business-data table carries `org_id` for tenant isolation (RLS at the
  multi-tenant stage).
- The AI layer will see only pre-computed summaries — never raw rows or the DB.

## Build stages

- **Stage 0 (done):** scaffold + security baseline + schema + auth + protected shell.
- **Stage 1 (done):** metrics core — manual entry + CSV import, Business Pulse KPI
  dashboard, metric detail with Recharts.
- **Stage 2 (done):** per-customer API connector — Zod-validated config (encrypted
  at rest), field-mapping normalize engine, windowed idempotent sync, `Sync now` +
  a `CRON_SECRET`-guarded `/api/cron/sync` trigger, Data Sources UI, dev mock endpoint.
- **Stage 3 (done):** Ask layer — server-computed metric summaries passed to Claude
  (`claude-sonnet-5` by default), structured grounded answers (drivers, suggested
  actions, source-metric links, confidence), rate-limited, logged to `ai_query`. The
  model never sees raw rows. Needs `ANTHROPIC_API_KEY`; degrades gracefully without it.
- **Stage 4 (done):** Business Watch — alert rules (pct drop/rise, below/above
  target or threshold) with severity, deterministic material-change detection,
  AI-written grounded explanations (insights), and a "Good morning — N things
  changed" digest via Mailtrap (graceful no-op when unconfigured).
  `CRON_SECRET`-guarded `/api/cron/watch`; Alerts UI + dashboard banner.
- **Stage 5 (done):** Actions — AI generates grounded, prioritized recommended
  next steps (title, rationale, priority, source-metric links); accept / dismiss /
  mark-done tracking; regenerate replaces open suggestions; also folded into the
  nightly watch + digest ("Do next").
- **Financial Reports (done):** a general ledger (chart of accounts + transactions)
  with generic CSV import (maps QuickBooks/Wave exports; natural-direction amounts).
  A self-designing report engine derives **Profit & Loss** (month/quarter/year),
  **Balance Sheet**, **Cash movement**, and **Payroll** from the customer's own
  accounts. A bridge derives headline KPIs (revenue, expenses, net profit, cash,
  payroll) into `metric_value` so Ask/Watch/Actions run on real financials.
- **Stage 6:** SaaS-ization (multi-tenant orgs, billing, RLS, onboarding).

### Connector config (Stage 2)

An API source is configured with JSON like:

```jsonc
{
  "baseUrl": "https://api.example.com",
  "auth": { "type": "bearer", "token": "…" },   // none | apiKey | bearer | basic
  "endpoints": [
    {
      "path": "/v1/metrics",
      "rowsPath": "data",                          // path to the array of rows
      "mappings": [
        { "metricKey": "website_leads", "valuePath": "leads",
          "periodStartPath": "month_start", "periodEndPath": "month_end" }
      ]
    }
  ]
}
```

Secrets in the config are encrypted at rest (AES-256-GCM). Sync replaces this
source's rows within the fetched period window (idempotent) and never touches
manual/other-source data. New metric keys get an auto-created definition.
