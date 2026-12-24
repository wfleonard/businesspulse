import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  numeric,
  jsonb,
  integer,
  index,
  uniqueIndex,
  pgEnum,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

/* ------------------------------------------------------------------ */
/* better-auth core tables                                             */
/* Field (property) names must match better-auth's model field names. */
/* ------------------------------------------------------------------ */

/**
 * Admins see every lead and the dashboard; customers see only their own
 * account (docs/customer-accounts-plan.md). Sign-up makes customers; approving
 * an access request makes admins.
 */
export const userRoleEnum = pgEnum('user_role', ['admin', 'customer'])

export type UserRole = (typeof userRoleEnum.enumValues)[number]

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  role: userRoleEnum('role').notNull().default('customer'),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)]
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)]
)

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)]
)

/* ------------------------------------------------------------------ */
/* Tenancy — one org per user in MVP; the seam for multi-tenant SaaS.  */
/* Every business-data table carries org_id from day one.             */
/* ------------------------------------------------------------------ */

export const organization = pgTable('organization', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const memberRoleEnum = pgEnum('member_role', ['owner', 'admin', 'member'])

export const membership = pgTable(
  'membership',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull().default('owner'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('membership_org_user_idx').on(t.orgId, t.userId),
    index('membership_user_idx').on(t.userId),
  ]
)

/* ------------------------------------------------------------------ */
/* Data sources — manual / csv / api. Credentials encrypted at rest.   */
/* ------------------------------------------------------------------ */

export const dataSourceKindEnum = pgEnum('data_source_kind', ['manual', 'csv', 'api'])
export const dataSourceStatusEnum = pgEnum('data_source_status', [
  'active',
  'paused',
  'error',
])

export const dataSource = pgTable(
  'data_source',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    kind: dataSourceKindEnum('kind').notNull(),
    name: text('name').notNull(),
    status: dataSourceStatusEnum('status').notNull().default('active'),
    /** AES-256-GCM ciphertext of the connector config (base URL, auth, mapping). */
    configEncrypted: text('config_encrypted'),
    lastSyncedAt: timestamp('last_synced_at'),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('data_source_org_idx').on(t.orgId)]
)

/* ------------------------------------------------------------------ */
/* Metrics — definitions + time-series values.                         */
/* ------------------------------------------------------------------ */

export const metricDirectionEnum = pgEnum('metric_direction', ['up_good', 'down_good'])

export const metricDefinition = pgTable(
  'metric_definition',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    label: text('label').notNull(),
    unit: text('unit'),
    category: text('category'),
    direction: metricDirectionEnum('direction').notNull().default('up_good'),
    target: numeric('target'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('metric_definition_org_key_idx').on(t.orgId, t.key)]
)

export const metricValue = pgTable(
  'metric_value',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    metricKey: text('metric_key').notNull(),
    periodStart: timestamp('period_start').notNull(),
    periodEnd: timestamp('period_end').notNull(),
    value: numeric('value').notNull(),
    sourceId: uuid('source_id').references(() => dataSource.id, {
      onDelete: 'set null',
    }),
    dimensions: jsonb('dimensions').$type<Record<string, string>>().default({}),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('metric_value_org_key_period_idx').on(t.orgId, t.metricKey, t.periodStart),
  ]
)

/* ------------------------------------------------------------------ */
/* General ledger — chart of accounts + transactions. Reports derive   */
/* from these, adapting to each customer's own accounts.               */
/* ------------------------------------------------------------------ */

export const accountTypeEnum = pgEnum('account_type', [
  'asset',
  'liability',
  'equity',
  'income',
  'expense',
])

export const ledgerAccount = pgTable(
  'ledger_account',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    code: text('code'),
    name: text('name').notNull(),
    type: accountTypeEnum('type').notNull(),
    /** free-form classifier: bank, accounts_receivable, cogs, payroll, … */
    subtype: text('subtype'),
    parentId: uuid('parent_id').references((): AnyPgColumn => ledgerAccount.id, {
      onDelete: 'set null',
    }),
    currency: text('currency').notNull().default('USD'),
    isActive: boolean('is_active').notNull().default(true),
    externalId: text('external_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('ledger_account_org_name_idx').on(t.orgId, t.name)]
)

export const ledgerEntry = pgTable(
  'ledger_entry',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccount.id, { onDelete: 'cascade' }),
    date: timestamp('date').notNull(),
    /** Signed amount in the account's NATURAL direction: positive increases the
     * account's normal balance (income +revenue, expense +cost, asset +value). */
    amount: numeric('amount').notNull(),
    description: text('description'),
    party: text('party'), // vendor / customer / employee
    category: text('category'),
    sourceId: uuid('source_id').references(() => dataSource.id, { onDelete: 'set null' }),
    externalId: text('external_id'),
    dimensions: jsonb('dimensions').$type<Record<string, string>>().default({}),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('ledger_entry_org_account_date_idx').on(t.orgId, t.accountId, t.date)]
)

/* ------------------------------------------------------------------ */
/* Insights, alerts, alert rules.                                      */
/* ------------------------------------------------------------------ */

export const insight = pgTable(
  'insight',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    metricKey: text('metric_key').notNull(),
    periodStart: timestamp('period_start').notNull(),
    periodEnd: timestamp('period_end').notNull(),
    delta: numeric('delta'),
    summary: text('summary').notNull(),
    drivers: jsonb('drivers').$type<unknown[]>().default([]),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('insight_org_idx').on(t.orgId)]
)

export const alertSeverityEnum = pgEnum('alert_severity', ['info', 'warning', 'critical'])
export const alertStatusEnum = pgEnum('alert_status', ['open', 'acknowledged', 'resolved'])

export const alertRule = pgTable(
  'alert_rule',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    metricKey: text('metric_key').notNull(),
    /** e.g. 'pct_drop', 'below_target', 'above_threshold' */
    condition: text('condition').notNull(),
    threshold: numeric('threshold'),
    channel: text('channel').notNull().default('email'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('alert_rule_org_idx').on(t.orgId)]
)

export const alert = pgTable(
  'alert',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    ruleId: uuid('rule_id').references(() => alertRule.id, { onDelete: 'set null' }),
    metricKey: text('metric_key').notNull(),
    severity: alertSeverityEnum('severity').notNull().default('warning'),
    status: alertStatusEnum('status').notNull().default('open'),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('alert_org_status_idx').on(t.orgId, t.status)]
)

/* ------------------------------------------------------------------ */
/* Recommendations — AI-suggested next actions the owner can act on.   */
/* ------------------------------------------------------------------ */

export const recommendationPriorityEnum = pgEnum('recommendation_priority', [
  'high',
  'medium',
  'low',
])
export const recommendationStatusEnum = pgEnum('recommendation_status', [
  'suggested',
  'accepted',
  'dismissed',
  'done',
])

export const recommendation = pgTable(
  'recommendation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    rationale: text('rationale').notNull(),
    priority: recommendationPriorityEnum('priority').notNull().default('medium'),
    metricRefs: jsonb('metric_refs').$type<string[]>().default([]),
    status: recommendationStatusEnum('status').notNull().default('suggested'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('recommendation_org_status_idx').on(t.orgId, t.status)]
)

/* ------------------------------------------------------------------ */
/* Audit & AI query logs — references only, never raw values/secrets.  */
/* ------------------------------------------------------------------ */

export const aiQuery = pgTable(
  'ai_query',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    question: text('question').notNull(),
    metricRefs: jsonb('metric_refs').$type<string[]>().default([]),
    model: text('model'),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('ai_query_org_idx').on(t.orgId)]
)

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').references(() => organization.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    target: text('target'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_log_org_idx').on(t.orgId)]
)

/* ------------------------------------------------------------------ */
/* Pulse client accounts (docs/pulse-plan.md). A customer has at most   */
/* one business; everything they own hangs off it, and deleting the    */
/* account deletes the business and all of it.                         */
/* ------------------------------------------------------------------ */

export const business = pgTable(
  'business',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Unique for now: one business per account. Null when the admin set it up with no login. */
    userId: text('user_id')
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Main website, normalized like aeo_request.domain. */
    domain: text('domain').notNull(),
    /** Other sites the business runs; citations of these count as its own. */
    otherDomains: jsonb('other_domains').$type<string[]>().notNull().default([]),
    /** Other names it goes by, such as a trade name or initials; answers using them count as naming it. */
    aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
    /** An active panel's slug, or null for "Something else" (a custom question set). */
    panelSlug: text('panel_slug'),
    /** What the business does, in their words, when no industry fits. */
    customIndustry: text('custom_industry').notNull().default(''),
    service: text('service').notNull(),
    city: text('city').notNull(),
    state: text('state').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('business_domain_idx').on(t.domain)]
)

/**
 * queued: waiting for the worker. reading: the worker is reading the site.
 * ready: the client should confirm it. confirmed: the client confirmed it.
 * failed: it couldn't be written (the admin sees why).
 */
export const businessBriefStatusEnum = pgEnum('business_brief_status', ['queued', 'reading', 'ready', 'confirmed', 'failed'])

/** What the client confirmed: the services, buyers, and area their questions are built on. */
export type ConfirmedBrief = {
  offerings: string[]
  notOffered: string[]
  buyers: string[]
  scope: string
  places: string[]
  notes: string
  /** The client's answers to the brief's open questions (added November 9; older briefs have none). */
  answers?: { question: string; answer: string }[]
}

/**
 * A business's brief, from the site deep dive (docs/business-panel-plan.md).
 * One per business; a new read replaces it. The worker claims queued rows with
 * a lease, like runs.
 */
export const businessBrief = pgTable('business_brief', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id')
    .notNull()
    .unique()
    .references(() => business.id, { onDelete: 'cascade' }),
  status: businessBriefStatusEnum('status').notNull().default('queued'),
  /** The AI brief (src/lib/aeo/brief.ts BusinessBrief). */
  brief: jsonb('brief').$type<import('@/lib/aeo/brief').BusinessBrief>(),
  /** Pages read and how they were found, for the admin view. */
  pages: jsonb('pages').$type<{ url: string; title: string }[]>().notNull().default([]),
  crawlSource: text('crawl_source'),
  confirmed: jsonb('confirmed').$type<ConfirmedBrief>(),
  attempts: integer('attempts').notNull().default(0),
  lockedAt: timestamp('locked_at'),
  leaseToken: uuid('lease_token'),
  costUsd: numeric('cost_usd').notNull().default('0'),
  error: text('error'),
  /** When this read was asked for; limits re-reads to one a day. */
  requestedAt: timestamp('requested_at').notNull().defaultNow(),
  readAt: timestamp('read_at'),
  confirmedAt: timestamp('confirmed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

/**
 * queued/drafting: Claude is writing it. draft: waiting for the admin.
 * approved: the version Pulse runs ask. retired: replaced by a newer approved
 * version. failed: the draft couldn't be written.
 */
export const businessPanelStatusEnum = pgEnum('business_panel_status', [
  'queued',
  'drafting',
  'draft',
  'approved',
  'retired',
  'failed',
])

/** One question in a business panel, with what it tests and why it's there. */
export type BusinessPanelQuestion = {
  c: string
  q: string
  /** The confirmed offering it tests, or "general". */
  offering: string
  why: string
  /** Taken from an industry panel, or written for this business. */
  origin: 'library' | 'new' | 'admin'
  /** Re-asked by monitoring (docs/bp2/bp2-build-plan.md). Changing it never makes a new version. */
  baseline?: boolean
}

/**
 * A client's own question panel (docs/business-panel-plan.md): drafted from
 * the confirmed brief, approved by the admin, and versioned so reports
 * compare like with like.
 */
export const businessPanel = pgTable(
  'business_panel',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => business.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: businessPanelStatusEnum('status').notNull().default('queued'),
    questions: jsonb('questions').$type<BusinessPanelQuestion[]>().notNull().default([]),
    directoryDomains: jsonb('directory_domains').$type<string[]>().notNull().default([]),
    referenceDomains: jsonb('reference_domains').$type<string[]>().notNull().default([]),
    /** Industry panels used as the question library. */
    sourcePanels: jsonb('source_panels').$type<string[]>().notNull().default([]),
    model: text('model'),
    costUsd: numeric('cost_usd').notNull().default('0'),
    error: text('error'),
    /** The admin's note on what changed in this version. */
    note: text('note').notNull().default(''),
    attempts: integer('attempts').notNull().default(0),
    lockedAt: timestamp('locked_at'),
    leaseToken: uuid('lease_token'),
    approvedBy: text('approved_by').references(() => user.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('business_panel_version_uq').on(t.businessId, t.version),
    // At most one approved version per business.
    uniqueIndex('business_panel_approved_uq').on(t.businessId).where(sql`status = 'approved'`),
  ]
)

/* ------------------------------------------------------------------ */
/* AEO snapshots — public, pre-account submissions. Deliberately NOT   */
/* org-scoped: these are Saxon's operational data, visible only to the */
/* admin. See docs/aeo-build-spec.md, Section 6.                       */
/* ------------------------------------------------------------------ */

export type AeoSource = { url: string; title: string; cited: boolean }
export type AeoRival = { host: string; title: string; cited: boolean }

/** Questions generated for one run when no canned panel fits the business. */
export type AeoGeneratedPanel = {
  questions: { c: string; q: string }[]
  referenceDomains: string[]
  model: string
  /** False when the site couldn't be read and questions came from the form alone. */
  siteRead: boolean
  /** The industry the generator named, for the panel backlog (runs from November 9, 2026). */
  industry?: string
  costUsd: number
  generatedAt: string
}

export const aeoLeadStatusEnum = pgEnum('aeo_lead_status', [
  'new',
  'contacted',
  'won',
  'ignored',
])
/**
 * snapshot: free, 20 questions on Perplexity. full: legacy. pulse: a client's paid run, every
 * question on all four assistants. monitor: a scheduled run of the panel's baseline questions.
 */
export const aeoRunTierEnum = pgEnum('aeo_run_tier', ['snapshot', 'full', 'pulse', 'monitor'])
/** canned: an industry panel. generated: written for one snapshot. business: a client's approved business panel. */
export const aeoPanelSourceEnum = pgEnum('aeo_panel_source', ['canned', 'generated', 'business'])
/** form: the public snapshot form. outbound: a prospect snapshot run from the dashboard. */
export const aeoRequestSourceEnum = pgEnum('aeo_request_source', ['form', 'outbound'])
export const aeoRunStatusEnum = pgEnum('aeo_run_status', ['queued', 'running', 'done', 'failed'])

/** Canned vertical question panels. Questions carry slots like {service} and {state}. */
export const aeoPanel = pgTable('aeo_panel', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  questions: jsonb('questions').$type<{ c: string; q: string }[]>().notNull(),
  directoryDomains: jsonb('directory_domains').$type<string[]>().notNull().default([]),
  /** Non-competitors for this vertical: regulators, trade press, manufacturers. */
  referenceDomains: jsonb('reference_domains').$type<string[]>().notNull().default([]),
  version: integer('version').notNull().default(1),
  isActive: boolean('is_active').notNull().default(true),
  /**
   * Set once the panel is edited or created in the dashboard. From then on the
   * database is its source of truth and `npm run aeo:panels` leaves it alone.
   */
  editedAt: timestamp('edited_at'),
  /**
   * Hosts set aside from the "cited across runs" suggestions, usually real
   * competitors. Not panel content: changing it doesn't bump the version.
   */
  dismissedDomains: jsonb('dismissed_domains').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

/** Each version a panel has had, so a report's panel version can be looked up and changes compared. */
export const aeoPanelVersion = pgTable(
  'aeo_panel_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    panelId: uuid('panel_id')
      .notNull()
      .references(() => aeoPanel.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    name: text('name').notNull(),
    questions: jsonb('questions').$type<{ c: string; q: string }[]>().notNull(),
    directoryDomains: jsonb('directory_domains').$type<string[]>().notNull(),
    referenceDomains: jsonb('reference_domains').$type<string[]>().notNull(),
    note: text('note').notNull().default(''),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('aeo_panel_version_uq').on(t.panelId, t.version)]
)

export const aeoPanelBacklogStatusEnum = pgEnum('aeo_panel_backlog_status', ['planned', 'drafted', 'skipped'])

/** A panel Claude drafted from a backlog entry, waiting for review. */
export type AeoPanelDraft = {
  name: string
  questions: { c: string; q: string }[]
  directoryDomains: string[]
  referenceDomains: string[]
  model: string
  costUsd: number
  generatedAt: string
}

/**
 * Industries worth a panel, ranked. Seeded from src/lib/aeo/panels/backlog.ts
 * by `npm run aeo:panels`; an entry is live once a panel with its slug exists.
 */
export const aeoPanelBacklog = pgTable('aeo_panel_backlog', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  rank: integer('rank').notNull(),
  /** Who buys, which steers the questions a draft asks. */
  buyers: text('buyers').notNull().default(''),
  /** Why it is worth building. */
  rationale: text('rationale').notNull().default(''),
  /** Extra direction for Claude's draft, written in the dashboard. */
  guidance: text('guidance').notNull().default(''),
  status: aeoPanelBacklogStatusEnum('status').notNull().default('planned'),
  draft: jsonb('draft').$type<AeoPanelDraft>(),
  /**
   * Free snapshots that needed questions written on the spot for this industry
   * ("Something else" on the form). Entries with demand but no seed come from
   * snapshots themselves.
   */
  requestCount: integer('request_count').notNull().default(0),
  /** The websites behind requestCount, so a re-check or a repeat snapshot of one business counts once. */
  requestDomains: jsonb('request_domains').$type<string[]>().notNull().default([]),
  lastRequestedAt: timestamp('last_requested_at'),
  /** Set once the admin is emailed that demand crossed the threshold, so it's sent once. */
  demandNotifiedAt: timestamp('demand_notified_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const monitorPlanEnum = pgEnum('monitor_plan', ['monitor', 'professional'])
export const monitorCadenceEnum = pgEnum('monitor_cadence', ['weekly', 'monthly'])

/**
 * When a business's baseline questions are re-asked (docs/bp2/bp2-build-plan.md, M1).
 * One per business. The snapshot worker queues a `monitor` run for each due slot;
 * aeo_run's unique (schedule_id, slot_at) keeps a slot from running twice.
 */
export const monitorSchedule = pgTable(
  'monitor_schedule',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .unique()
      .references(() => business.id, { onDelete: 'cascade' }),
    plan: monitorPlanEnum('plan').notNull().default('professional'),
    cadence: monitorCadenceEnum('cadence').notNull().default('weekly'),
    enabled: boolean('enabled').notNull().default(false),
    /** IANA zone the slot times are in. */
    timezone: text('timezone').notNull().default('America/New_York'),
    /** Weekly: 0 Sunday to 6 Saturday. */
    weekday: integer('weekday').notNull().default(1),
    /** Monthly: 1 to 28, so every month has it. */
    monthDay: integer('month_day').notNull().default(1),
    /** Local time of day, HH:MM. */
    localTime: text('local_time').notNull().default('06:00'),
    /** The next slot to run, in UTC. Null while disabled. */
    nextDueAt: timestamp('next_due_at'),
    /** Monitor spend for the business in a calendar month (UTC) stops here. */
    monthlyCapUsd: numeric('monthly_cap_usd').notNull().default('30'),
    lastSlotAt: timestamp('last_slot_at'),
    /** What happened at the last due slot: queued, or why it was skipped. */
    lastNote: text('last_note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('monitor_schedule_due_idx').on(t.enabled, t.nextDueAt)]
)

/**
 * One visibility run: both the job the worker claims and the report it produces.
 * Postgres is the queue (FOR UPDATE SKIP LOCKED) because Valkey runs without
 * persistence and would lose queued jobs on restart.
 */
export const aeoRun = pgTable(
  'aeo_run',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Unguessable report URL segment — 18 random bytes, base64url. */
    publicId: text('public_id').notNull().unique(),
    domain: text('domain').notNull(),
    /**
     * Other sites the business runs (dashboard snapshots only). Citations of any
     * of them count as the business's own. Questions stay seeded by `domain`.
     */
    otherDomains: jsonb('other_domains').$type<string[]>().notNull().default([]),
    tier: aeoRunTierEnum('tier').notNull().default('snapshot'),
    engines: jsonb('engines').$type<string[]>().notNull().default(['perplexity']),
    panelSource: aeoPanelSourceEnum('panel_source').notNull(),
    panelSlug: text('panel_slug'),
    panelVersion: integer('panel_version'),
    /** Generated runs only. Stored so a retry asks the same questions without paying to generate them again. */
    generatedPanel: jsonb('generated_panel').$type<AeoGeneratedPanel>(),
    /** Admin re-runs: claimed even when today's spend is over the cap. */
    bypassSpendCap: boolean('bypass_spend_cap').notNull().default(false),
    /**
     * Pulse runs only: the client business that owns this run. Snapshot runs stay
     * null because one snapshot run can be shared by several requests.
     */
    businessId: uuid('business_id').references(() => business.id, { onDelete: 'cascade' }),
    /** Pulse runs on a business panel: the version they asked. */
    businessPanelId: uuid('business_panel_id').references(() => businessPanel.id, { onDelete: 'set null' }),
    /** Monitor runs: the schedule and the slot they ran for. */
    scheduleId: uuid('schedule_id').references(() => monitorSchedule.id, { onDelete: 'set null' }),
    slotAt: timestamp('slot_at'),
    /** Monitor runs: the baseline questions at queue time, so a retry asks the same ones. */
    questionFilter: jsonb('question_filter').$type<string[]>(),
    /** Views of the finished report by visitors (not bots or signed-in admins), recorded by the report page. */
    reportViewCount: integer('report_view_count').notNull().default(0),
    reportFirstViewedAt: timestamp('report_first_viewed_at'),
    reportLastViewedAt: timestamp('report_last_viewed_at'),
    status: aeoRunStatusEnum('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    /**
     * Running: last heartbeat; the run is reclaimable once this is older than the
     * lease. Queued after a failed attempt: when that attempt ended, which gates
     * the retry delay.
     */
    lockedAt: timestamp('locked_at'),
    /** Set on claim. Every write back to the run requires it, so a worker that lost its lease can't clobber the one that took over. */
    leaseToken: uuid('lease_token'),
    questionCount: integer('question_count').notNull().default(0),
    /** Questions where the business's own site was cited by at least one engine. */
    citedCount: integer('cited_count').notNull().default(0),
    costUsd: numeric('cost_usd').notNull().default('0'),
    error: text('error'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
  },
  (t) => [
    index('aeo_run_status_created_idx').on(t.status, t.createdAt),
    index('aeo_run_domain_idx').on(t.domain),
    index('aeo_run_business_idx').on(t.businessId),
    uniqueIndex('aeo_run_schedule_slot_uq').on(t.scheduleId, t.slotAt),
  ]
)

/** One public form submission. Several requests may share one run (30-day reuse). */
export const aeoRequest = pgTable(
  'aeo_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    businessName: text('business_name').notNull(),
    /** Normalized: lowercase, no scheme, no path, no leading "www.". */
    domain: text('domain').notNull(),
    service: text('service').notNull(),
    city: text('city').notNull(),
    state: text('state').notNull(),
    /** Chosen vertical, or null for a generated panel. */
    panelSlug: text('panel_slug'),
    contactConsent: boolean('contact_consent').notNull().default(false),
    /** sha256 of the emailed token; the token itself is never stored. */
    verifyTokenHash: text('verify_token_hash').notNull().unique(),
    verifyExpiresAt: timestamp('verify_expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    ipAddress: text('ip_address'),
    leadStatus: aeoLeadStatusEnum('lead_status').notNull().default('new'),
    /** Outbound requests never get the automatic report email and stay out of the form funnel. */
    source: aeoRequestSourceEnum('source').notNull().default('form'),
    /** Set when they unsubscribe from the re-check email; contact consent is cleared with it. */
    unsubscribedAt: timestamp('unsubscribed_at'),
    /** Set when the retention sweep erased the contact details (email, business name, IP). */
    anonymizedAt: timestamp('anonymized_at'),
    runId: uuid('run_id').references(() => aeoRun.id, { onDelete: 'set null' }),
    /**
     * The client account this snapshot belongs to: set when the account's
     * confirmed email matches the email that verified the snapshot. Linked
     * requests are kept past the retention sweep and deleted with the account.
     */
    businessId: uuid('business_id').references(() => business.id, { onDelete: 'cascade' }),
    /** When the "report ready" email went out. Null until then; the worker sweeps for these. */
    reportEmailedAt: timestamp('report_emailed_at'),
    reportEmailAttempts: integer('report_email_attempts').notNull().default(0),
    reportEmailAttemptedAt: timestamp('report_email_attempted_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('aeo_request_domain_idx').on(t.domain),
    index('aeo_request_email_idx').on(t.email),
    index('aeo_request_created_idx').on(t.createdAt),
    index('aeo_request_business_idx').on(t.businessId),
  ]
)

export const pulseReportStatusEnum = pgEnum('pulse_report_status', ['queued', 'writing', 'ready', 'failed'])

/**
 * What to fix for one Pulse run (docs/pulse-plan.md §4.4): site checks read
 * from the live site and the prioritized fixes Claude wrote from them and the
 * answers. One per run; the worker writes it after the run finishes.
 */
export const pulseReport = pgTable('pulse_report', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id')
    .notNull()
    .unique()
    .references(() => aeoRun.id, { onDelete: 'cascade' }),
  status: pulseReportStatusEnum('status').notNull().default('queued'),
  checks: jsonb('checks').$type<import('@/lib/aeo/site-checks').SiteCheck[]>().notNull().default([]),
  fixes: jsonb('fixes').$type<import('@/lib/aeo/fixes').FixItem[]>().notNull().default([]),
  model: text('model'),
  costUsd: numeric('cost_usd').notNull().default('0'),
  error: text('error'),
  attempts: integer('attempts').notNull().default(0),
  lockedAt: timestamp('locked_at'),
  leaseToken: uuid('lease_token'),
  /** When the client was told the report is ready. */
  emailedAt: timestamp('emailed_at'),
  /** Monitor runs only: when an admin shared the report. Until then the client can't see it. */
  sharedAt: timestamp('shared_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const runAnalysisStatusEnum = pgEnum('run_analysis_status', ['queued', 'running', 'done', 'failed'])

/** The recommendation pass and scores for a finished monitor run. One per run. */
export const runAnalysis = pgTable('run_analysis', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id')
    .notNull()
    .unique()
    .references(() => aeoRun.id, { onDelete: 'cascade' }),
  status: runAnalysisStatusEnum('status').notNull().default('queued'),
  model: text('model'),
  extractorVersion: text('extractor_version'),
  analyzed: integer('analyzed').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  costUsd: numeric('cost_usd').notNull().default('0'),
  error: text('error'),
  attempts: integer('attempts').notNull().default(0),
  lockedAt: timestamp('locked_at'),
  leaseToken: uuid('lease_token'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

/**
 * AVI scores for one run: overall, per assistant (engine:claude), and per
 * question type (category:cost). score is null when the slice has too little
 * usable data. Runs compare only within the same cohort_key.
 */
export const visibilityScore = pgTable(
  'visibility_score',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => aeoRun.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => business.id, { onDelete: 'cascade' }),
    slice: text('slice').notNull(),
    scoreVersion: text('score_version').notNull(),
    cohortKey: text('cohort_key').notNull(),
    components: jsonb('components').$type<{ m: number; r: number; c: number; p: number } | null>(),
    score: numeric('score'),
    usable: integer('usable').notNull(),
    planned: integer('planned').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('visibility_score_run_slice_uq').on(t.runId, t.slice, t.scoreVersion),
    index('visibility_score_business_idx').on(t.businessId, t.slice, t.createdAt),
  ]
)

export const businessCompetitorStatusEnum = pgEnum('business_competitor_status', ['suggested', 'confirmed', 'dismissed'])

/**
 * What the business says about a site cited in its answers (docs/bp2/bp2-build-plan.md,
 * M3). Sites with no row are suggestions; dismissed ones are left off the competitor list.
 */
export const businessCompetitor = pgTable(
  'business_competitor',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => business.id, { onDelete: 'cascade' }),
    host: text('host').notNull(),
    status: businessCompetitorStatusEnum('status').notNull().default('suggested'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('business_competitor_host_uq').on(t.businessId, t.host)]
)

export const pulseOrderStatusEnum = pgEnum('pulse_order_status', ['pending', 'paid', 'expired', 'refunded'])

/**
 * One $100 Pulse purchase through Stripe Checkout (docs/pulse-plan.md §4.2).
 * Kept when the business is deleted (business_id set null): it's a financial
 * record. Amounts are in cents, as Stripe reports them.
 */
export const pulseOrder = pgTable(
  'pulse_order',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id').references(() => business.id, { onDelete: 'set null' }),
    status: pulseOrderStatusEnum('status').notNull().default('pending'),
    checkoutSessionId: text('checkout_session_id').unique(),
    paymentIntentId: text('payment_intent_id'),
    currency: text('currency').notNull().default('usd'),
    amountSubtotal: integer('amount_subtotal').notNull().default(0),
    amountTax: integer('amount_tax').notNull().default(0),
    amountTotal: integer('amount_total').notNull().default(0),
    customerEmail: text('customer_email'),
    /** The run this payment started. */
    runId: uuid('run_id').references(() => aeoRun.id, { onDelete: 'set null' }),
    /** Why an order was refunded automatically, or anything else worth knowing. */
    note: text('note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    paidAt: timestamp('paid_at'),
    refundedAt: timestamp('refunded_at'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('pulse_order_business_idx').on(t.businessId, t.createdAt), index('pulse_order_payment_intent_idx').on(t.paymentIntentId)]
)

export const fixRequestStatusEnum = pgEnum('fix_request_status', [
  'requested',
  'quoted',
  'paid',
  'in_progress',
  'done',
  'declined',
  'withdrawn',
  'refunded',
])

/**
 * A client's request to have Saxon fix the issues in one Pulse report
 * (docs/pulse-plan.md §4.6): requested from the report, scoped and priced by
 * the admin, paid through Stripe Checkout, then worked and closed. The issue
 * list is copied at request time, so a rewritten fix list can't change what
 * was agreed. Kept if the business is deleted: it's a financial record.
 */
export const fixRequest = pgTable(
  'fix_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id').references(() => business.id, { onDelete: 'set null' }),
    runId: uuid('run_id').references(() => aeoRun.id, { onDelete: 'set null' }),
    status: fixRequestStatusEnum('status').notNull().default('requested'),
    /** The fix list as the client saw it when they asked. */
    issues: jsonb('issues').$type<import('@/lib/aeo/fixes').FixItem[]>().notNull().default([]),
    /** From the client: site platform, who has access, anything else. */
    clientNote: text('client_note').notNull().default(''),
    /** From the admin: the agreed scope, shown to the client before they pay. */
    scope: text('scope').notNull().default(''),
    amountCents: integer('amount_cents').notNull().default(50_000),
    checkoutSessionId: text('checkout_session_id'),
    paymentIntentId: text('payment_intent_id'),
    amountTax: integer('amount_tax').notNull().default(0),
    amountTotal: integer('amount_total').notNull().default(0),
    /** Why it was declined, or a closing note. Shown to the client. */
    adminNote: text('admin_note').notNull().default(''),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    quotedAt: timestamp('quoted_at'),
    paidAt: timestamp('paid_at'),
    startedAt: timestamp('started_at'),
    doneAt: timestamp('done_at'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('fix_request_business_idx').on(t.businessId, t.createdAt),
    index('fix_request_payment_intent_idx').on(t.paymentIntentId),
  ]
)

/** One row per question × engine, as written by `panel.php job`. */
export const aeoResult = pgTable(
  'aeo_result',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => aeoRun.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    query: text('query').notNull(),
    engine: text('engine').notNull(),
    model: text('model'),
    ownCited: boolean('own_cited').notNull().default(false),
    nameMentioned: boolean('name_mentioned').notNull().default(false),
    directoryOnly: boolean('directory_only').notNull().default(false),
    ownRank: integer('own_rank'),
    rivals: jsonb('rivals').$type<AeoRival[]>().notNull().default([]),
    sources: jsonb('sources').$type<AeoSource[]>().notNull().default([]),
    answer: text('answer'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    searches: integer('searches').notNull().default(0),
    costUsd: numeric('cost_usd').notNull().default('0'),
    error: text('error'),
    /**
     * The recommendation pass (monitor runs, docs/bp2/bp2-build-plan.md D5).
     * Null until the answer is analyzed. recStance is recommended, positive,
     * neutral, negative, or absent; recExcerpt is a quote found in the answer.
     */
    recommended: boolean('recommended'),
    recStance: text('rec_stance'),
    recPosition: integer('rec_position'),
    recExcerpt: text('rec_excerpt'),
    /** Hosts from `rivals` whose business the answer recommends. */
    recRivals: jsonb('rec_rivals').$type<string[]>().notNull().default([]),
    extractorVersion: text('extractor_version'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('aeo_result_run_idx').on(t.runId)]
)

/**
 * A 30-day re-check: a fresh run for a consenting lead, and the email that
 * compares it with their first report. One per request.
 */
export const aeoRecheck = pgTable(
  'aeo_recheck',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => aeoRequest.id, { onDelete: 'cascade' }),
    runId: uuid('run_id')
      .notNull()
      .references(() => aeoRun.id, { onDelete: 'cascade' }),
    /** sha256 of the unsubscribe token, set when the email goes out. */
    tokenHash: text('token_hash').unique(),
    emailedAt: timestamp('emailed_at'),
    emailAttempts: integer('email_attempts').notNull().default(0),
    emailAttemptedAt: timestamp('email_attempted_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('aeo_recheck_request_idx').on(t.requestId), index('aeo_recheck_run_idx').on(t.runId)]
)

/** "Book a call" clicks from a report, recorded by /book. Deleted with the run. */
export const aeoBookingClick = pgTable(
  'aeo_booking_click',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => aeoRun.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('aeo_booking_click_run_idx').on(t.runId)]
)

/** BusinessPulse Monitor demand test: clicks on the $49 offer, and waitlist sign-ups, per report. */
export const aeoMonitorInterestKindEnum = pgEnum('aeo_monitor_interest_kind', ['click', 'waitlist'])

export const aeoMonitorInterest = pgTable(
  'aeo_monitor_interest',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => aeoRun.id, { onDelete: 'cascade' }),
    kind: aeoMonitorInterestKindEnum('kind').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    /** Waitlist rows: when the one launch email went out (Pulse replaced Monitor). */
    notifiedAt: timestamp('notified_at'),
  },
  (t) => [
    index('aeo_monitor_interest_run_idx').on(t.runId),
    // One waitlist sign-up per report; clicks can repeat.
    uniqueIndex('aeo_monitor_waitlist_run_uq').on(t.runId).where(sql`kind = 'waitlist'`),
  ]
)

/* ------------------------------------------------------------------ */
/* Follow-up email to snapshot leads (/dashboard/email)                 */
/* ------------------------------------------------------------------ */

/**
 * Follow-up email templates, written in light Markdown with @field merge
 * fields (see src/lib/aeo/mail-format.ts). Seeded from
 * src/lib/aeo/mail-templates.ts; edits in the dashboard are never overwritten.
 */
export const aeoMailTemplate = pgTable('aeo_mail_template', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  /** When to send it, shown next to the name in the picker. */
  description: text('description').notNull().default(''),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  position: integer('position').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const aeoMailSendStatusEnum = pgEnum('aeo_mail_send_status', ['sent', 'failed'])

/**
 * Each follow-up email sent to a lead, exactly as sent. The retention sweep
 * blanks the address, subject, and body along with the lead's contact details.
 */
export const aeoMailSend = pgTable(
  'aeo_mail_send',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => aeoRequest.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id').references(() => aeoMailTemplate.id, { onDelete: 'set null' }),
    toEmail: text('to_email').notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    status: aeoMailSendStatusEnum('status').notNull(),
    error: text('error'),
    /** sha256 of this email's unsubscribe token; the token itself is never stored. */
    tokenHash: text('token_hash').unique(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    sentAt: timestamp('sent_at').notNull().defaultNow(),
  },
  (t) => [index('aeo_mail_send_request_idx').on(t.requestId, t.sentAt), index('aeo_mail_send_sent_idx').on(t.sentAt)]
)

/**
 * A scan request from the /scan landing page: business name, website, and
 * email only. Not a snapshot request: nothing runs until someone starts a
 * snapshot for it from the dashboard. Contact details are erased on the same
 * schedule as snapshot requests.
 */
export const aeoScanRequest = pgTable(
  'aeo_scan_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessName: text('business_name').notNull(),
    /** Normalized like aeo_request.domain. */
    domain: text('domain').notNull(),
    email: text('email').notNull(),
    ipAddress: text('ip_address'),
    notifiedAt: timestamp('notified_at'),
    anonymizedAt: timestamp('anonymized_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('aeo_scan_request_created_idx').on(t.createdAt)]
)

/**
 * Requests for a BusinessPulse login, from /request-access. Every signed-in
 * user can see every lead, so nobody gets in without an admin approving them.
 * Approval creates the user and emails a link to set a password.
 */
export const accessRequestStatusEnum = pgEnum('access_request_status', ['pending', 'approved', 'declined'])

export const accessRequest = pgTable(
  'access_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    /** Why they need access, in their words. */
    note: text('note').notNull().default(''),
    status: accessRequestStatusEnum('status').notNull().default('pending'),
    ipAddress: text('ip_address'),
    notifiedAt: timestamp('notified_at'),
    decidedAt: timestamp('decided_at'),
    decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('access_request_status_created_idx').on(t.status, t.createdAt)]
)

export const schema = {
  user,
  session,
  account,
  verification,
  organization,
  membership,
  dataSource,
  metricDefinition,
  metricValue,
  ledgerAccount,
  ledgerEntry,
  insight,
  alertRule,
  alert,
  recommendation,
  aiQuery,
  auditLog,
  business,
  businessBrief,
  businessPanel,
  monitorSchedule,
  runAnalysis,
  visibilityScore,
  businessCompetitor,
  pulseReport,
  pulseOrder,
  fixRequest,
  aeoPanel,
  aeoPanelVersion,
  aeoPanelBacklog,
  aeoRun,
  aeoRequest,
  aeoResult,
  aeoBookingClick,
  aeoRecheck,
  aeoMonitorInterest,
  aeoMailTemplate,
  aeoMailSend,
}
