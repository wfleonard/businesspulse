# BusinessPulse 2.0 · Prioritized 90-Day MVP Backlog

**Source:** [BusinessPulse 2.0 Technical Requirements and System Architecture](BusinessPulse-2.0-Technical-Requirements-and-System-Architecture.md)  
**Target:** Controlled paid release on day 90, subject to launch checks  
**Planning assumption:** Six 14-calendar-day sprints, followed by six calendar days for release readiness and controlled enrollment. Day 1 is project kickoff. Validate sprint capacity and assign named owners after inspecting the existing application.

## MVP outcome

A pilot customer can sign in, subscribe, set up a business and a fixed set of buyer questions, and receive weekly AI visibility monitoring. The customer can see sampled answers, comparable visibility scores, basic competitor and citation evidence, and downloadable reports. BusinessPulse can enforce usage and spend limits, reconcile payments, pause monitoring when entitlement ends, and recover interrupted work. The existing snapshot, audit, and remediation journeys continue to work.

**P0** items are needed for the paid MVP or protect customer data, billing, and provider spend. **P1** items support the pilot and can be rescheduled if capacity is tight and the underlying acceptance criteria still pass. **P2** items are in the post-MVP backlog. Within each sprint, start prerequisites first. Suggested leads identify workstreams and may be filled by the same person.

| Sprint | Calendar days | Deliverable | Working demo or checkpoint |
|---|---|---|---|
| 1 | 1–14 | Existing-app inventory, staging, and tenant foundation | A staging user signs in and sees only their account data. The legacy flows have a regression baseline. |
| 2 | 15–28 | Profiles, versioned prompts, scheduler, and durable queue | A staged profile and schedule generate a single run per nominal slot and recover from queue redelivery. Foundation checkpoint on day 30. |
| 3 | 29–42 | Metered provider calls and recoverable monitoring | A run stores a raw AI answer, usage, cost, and evidence of recovery from a provider failure. |
| 4 | 43–56 | Evidence extraction, scoring, and pilot monitoring | Two equivalent runs compare correctly. Changed methodology and missing data are visible. Weekly pilot runs begin by day 60 if the pipeline is ready. |
| 5 | 57–70 | Customer dashboard, Stripe, and access enforcement | A test customer subscribes, sees their dashboard, and loses billable monitoring access when entitlement ends. |
| 6 | 71–84 | Reports, alerts, operational controls, and release regression | A paid test account completes the full journey. Operations demonstrates a timed restore and replay. |
| Release | 85–90 | Launch decision, controlled enrollment, and support handoff | Approvers review the release evidence and open the paid cohort if the checks pass. |

**Critical path:** Existing-app inventory and authentication → tenant boundaries → schedules and durable jobs → metered provider calls → evidence and scoring → customer dashboard → release verification. Stripe setup can proceed in parallel once the account model is stable. Public enrollment depends on both monitoring and billing readiness.

## Sprint 1 · Inspect the current application and establish tenant boundaries

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-01 | P0 · Platform | Inventory the PHP portal, auth, assessment engine, data, deployment, and one-time purchases. Record reuse points and blockers. | The team can trace the sign-in, snapshot, audit purchase and remediation journeys. A staging baseline captures their current behavior. | Access to the code, database structure and staging |
| MVP-02 | P0 · Platform | Set up staging for portal, FastAPI, MySQL, Redis, and workers. Separate test credentials and configure deployment checks. | Portal and service health checks pass, schema migration runs on staging, and production credentials are absent. | MVP-01 |
| MVP-03 | P0 · Backend | Add account, membership, and business-access migrations. Choose the existing-user mapping and implement an additive test backfill. | Duplicate membership and invalid ownership mappings are rejected. Backfill counts reconcile on representative data. | MVP-01, MVP-02 |
| MVP-04 | P0 · Backend | Connect portal identity to FastAPI. Implement Owner, Analyst and Viewer permissions, tenant-scoped reads, and request audit IDs. | A scoped user can reach permitted routes. A revoked member, unassigned viewer, and member of another account cannot read the protected fixtures. | MVP-03 |
| MVP-05 | P0 · Product/QA | Confirm pilot businesses and their consent, decide launch approval owners, and set up Stripe test access and provider capability checks. | Named pilot contacts and launch approvers are recorded. The team has a path to procure or verify each test credential. | MVP-01 |

**Sprint exit:** Staging sign-in works with tenant checks. Existing customer flows have repeatable test steps. The team knows which application components can be reused and which need an adapter.

## Sprint 2 · Build business setup, schedules, and durable jobs

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-06 | P0 · Backend/Portal | Deliver business setup with domain, locale, market, aliases, and business assignments. Add the profile API and portal form. | An owner can create a profile and assign access. Concurrent edits are handled and account isolation is covered in staging. | MVP-03, MVP-04 |
| MVP-07 | P0 · Backend/Portal | Add buyer-question revisions, baseline and discovery labels, and published prompt sets. Add portal controls for managing them. | Revising a question preserves existing prompt sets and run history. The schedule references specific published revisions. | MVP-06 |
| MVP-08 | P0 · Backend | Store versioned provider settings and implement weekly scheduling plus manual-run submission. Add schedule and run-status API contracts. | The system handles repeated and skipped local clock times, a restart, and a repeated manual idempotency key. A repeated tick creates one run per slot. | MVP-07 |
| MVP-09 | P0 · Platform | Build the MySQL transactional outbox, worker leases, watchdog, queue routing, and run finalization with a fake provider. | A queued run survives broker interruption. A crash or duplicate task cannot publish duplicate results. Stale runs reach a visible terminal state. | MVP-02, MVP-08 |
| MVP-10 | P1 · QA | Automate core regression fixtures for the legacy snapshot, audit, and remediation flows. | QA can rerun the baseline on staging at each release candidate. A manual script remains available for any steps requiring provider test setup. | MVP-01, MVP-02 |

**Day 30 checkpoint:** Verify tenant-scoped profile and prompt operations, immutable historical inputs, scheduler recovery, and unchanged one-time journeys against the baseline.

## Sprint 3 · Run monitored queries with cost and retry controls

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-11 | P0 · Backend | Implement call attempt records, usage ledger, atomic budget reservations and settlement. Enforce limits before each billable provider or extraction call. | Two workers competing for the last reservation cannot both spend it. Retries reserve separately and unknown outcomes remain visible for reconciliation. | MVP-09 |
| MVP-12 | P0 · Backend | Implement the provider adapter contract and first end-to-end adapter. Store raw answer, native citations, actual model, search mode, provider request ID, and usage. | A staging run proves search-backed answers, citation provenance and cost attribution. Missing provider fields are flagged in the normalized result. | MVP-05, MVP-09, MVP-11 |
| MVP-13 | P0 · Backend | Implement and qualify the remaining OpenAI, Anthropic, Gemini and Perplexity adapters as applicable. Run independent test tasks per provider. | Each enabled provider passes its own search, citation and usage checks. Operations can disable an unqualified provider. The release owner signs off on any reduced launch coverage. | MVP-05, MVP-12 |
| MVP-14 | P0 · Backend/Platform | Handle provider throttling, deadlines, backoff, duplicate tasks, and ambiguous paid calls. Add a global spend ceiling and provider pause controls. | Staging shows bounded retries, safe behavior after uncertain acknowledgement, and partial or failed runs when appropriate. A pause blocks further outbound calls after it takes effect. | MVP-09, MVP-11, MVP-12 |
| MVP-15 | P0 · Product/Backend | Set sample counts, enabled features, quota units and test price mappings as versioned pilot plan configuration. Prepare the Stripe test catalog in parallel. | A reviewer can trace a proposed monitoring schedule to volume and estimated cost. Unknown plans fail validation. The live plan remains disabled until approved. | MVP-05, MVP-11 |

**Sprint exit:** A metered run works end to end. QA has evidence that retries, interrupted provider calls, and concurrency respect the spend controls.

## Sprint 4 · Produce evidence, comparable scores, and pilot baselines

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-16 | P0 · Backend | Extract and validate business mentions, recommendations, competitors, and citations from persisted answers. Store excerpts and extractor versions. | Labeled fixtures distinguish an explicit recommendation from a mention and provider citations from links in answer text. Insights link back to retained evidence. | MVP-12, MVP-14 |
| MVP-17 | P0 · Backend/Product | Calculate AVI v1, coverage, and comparable changes. Implement immutable publication revisions and insufficient-data behavior. | Fixtures verify all five components. The initial overall threshold is at least 70% usable planned samples and at least 10 usable samples, subject to pilot validation. A provider, cohort or method mismatch cannot produce an unmatched delta. | MVP-16 |
| MVP-18 | P0 · Backend | Expose timeline, run evidence, basic competitor and citation endpoints with counts, filters and scoped pagination. | Counts reconcile to raw samples and denied users cannot retrieve evidence by guessed or previously valid IDs. | MVP-04, MVP-16, MVP-17 |
| MVP-19 | P0 · Product/QA | Publish draft methodology and start weekly monitoring for qualified pilot businesses. Confirm a baseline prompt set and compare initial extracts to raw answers. | The pilot log records coverage, quality and spend per account and which providers were enabled. Schedule eight weekly runs per participating business. | MVP-05, MVP-13, MVP-17, MVP-18 |
| MVP-20 | P1 · Product/QA | Build a pilot review sheet for feedback, evidence errors and report usefulness. | A reviewer can record the source run, owner, resolution and impact of each issue. | MVP-19 |

**Day 60 checkpoint:** A qualified provider can produce a costed, evidence-backed score. Comparable and incomplete runs have distinct outputs. Weekly pilot runs are underway, or the blocker and its impact on day 90 are recorded.

## Sprint 5 · Ship the dashboard and recurring subscriptions in staging

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-21 | P0 · Portal | Build the dashboard overview and evidence drill-down. Include charts with a table equivalent, provider and time filters, sample coverage and next run. | A customer can trace a score or competitor/citation count to a usable answer and distinguish loading, empty, partial and insufficient-data states. | MVP-18 |
| MVP-22 | P0 · Billing | Implement owner-only Stripe Checkout and portal session creation. Map account to customer and permit only configured price IDs. | Concurrent checkout attempts reuse the pending operation. A browser redirect never grants access on its own. | MVP-04, MVP-15 |
| MVP-23 | P0 · Billing | Implement signed webhook intake, durable event deduplication, and subscription reconciliation from authoritative Stripe state. | Duplicate, delayed, and out-of-order events converge on the same entitlement. An invalid signature and a mismatched account or price cannot provision access. | MVP-09, MVP-15, MVP-22 |
| MVP-24 | P0 · Billing/Backend | Enforce effective entitlements on schedules, job claims, reports and billing views. Implement renewal, payment failure, cancellation and reactivation behavior. | Effective cancellation stops new billable calls while retaining permitted reports and independent purchases. Reactivation schedules the next entitled future slot. | MVP-11, MVP-22, MVP-23 |
| MVP-25 | P1 · Product/Billing | Add an internal revenue and spend summary by account. Normalize recurring line items to monthly revenue and show one-time revenue separately. | Internal totals reconcile to a fixture with plan changes, discounts and one-time purchases. The usage ledger remains available independently of this summary. | MVP-11, MVP-23 |

**Sprint exit:** A test user can subscribe through Stripe, see authorized evidence and usage, cancel, and retain allowed history. Complete the entitlement tests before enabling any live subscription.

## Sprint 6 · Add reports and alerts, then verify release readiness

| Ticket | Priority · Lead | Sprint task and deliverable | Done when | Depends on |
|---|---|---|---|---|
| MVP-26 | P0 · Backend/Portal | Generate monthly PDF snapshots and private downloadable reports. Add report status and authorized download endpoints. | A PDF shows time window, coverage, score, evidence and methodology. A revoked viewer cannot retrieve a new download URL. A resumed job reuses the existing report record. | MVP-17, MVP-18, MVP-24 |
| MVP-27 | P0 · Backend | Queue weekly summaries and entitled alerts. Enforce comparability, preferences, cooldowns and delivery deduplication. | Replay creates one logical alert. Missing coverage suppresses movement alerts. Ambiguous delivery is reconciled before retry. | MVP-09, MVP-17, MVP-24 |
| MVP-28 | P0 · Platform | Add monitoring for schedule lag, provider health, coverage, spend, Stripe reconciliation and report delivery. Validate backup and restart runbooks with a timed restore. | Operations can find a failed run, trace cost, pause spending, restore data, and replay queues and webhooks without duplicate customer outcomes. Logs omit secrets, payment details and raw responses. | MVP-14, MVP-23, MVP-26, MVP-27 |
| MVP-29 | P0 · QA | Run end-to-end staging regression across new and legacy entry points. Verify tenant scoping, browser session protections, safe rendering of model content, billing replay, and report and alert permissions. | QA records pass/fail evidence for all P0 stories and retests high-impact fixes. Test data contains multiple accounts, roles and subscription states. Unsafe model content displays as inert text. | MVP-10 or the baseline in MVP-01, MVP-21, MVP-24, MVP-26, MVP-27 |
| MVP-30 | P0 · Product/Platform | Approve live plan limits, retention, enabled providers, beta support and rollback responsibilities. Reconcile selected provider jobs against available usage data. | Named approvers record decisions, the launch cohort, cost exposure, known gaps and the response plan for a spend or billing incident. | MVP-15, MVP-19, MVP-23, MVP-28 |

## Days 85–90 · Verify, decide, and release

| Ticket | Priority · Lead | Timing and task | Done when | Depends on |
|---|---|---|---|---|
| MVP-31 | P0 · QA/Platform | Days 85–87. Deploy the release candidate behind enrollment controls, finish load and recovery checks, and resolve blocking defects. | Staging evidence covers scheduling lag, dashboard performance, restore/replay, provider usage, subscription changes and legacy flows. Exceptions have named owners. | MVP-28, MVP-29, MVP-30 |
| MVP-32 | P0 · Product/Operations | Days 88–89. Hold a go/no-go review and verify stop controls. Approve the cohort, support coverage and spending ceiling. | Every launch gate below is accounted for. Open blockers prevent paid enrollment. Verify the switch can pause new enrollment and outbound spending independently. | MVP-31 |
| MVP-33 | P0 · Operations/QA | Day 90. If cleared, enroll the first authorized paid cohort and verify the production path from checkout to the first entitled run and report generation or confirmed queue state. | The team confirms billing reconciliation, expected usage and account isolation for the opened cohort, with follow-up checks scheduled for the first normal monitoring and notification cycles. If a stop condition triggers, pause enrollment or outbound work as appropriate. | MVP-32 |

## Launch gates and definition of done

- **Data and security:** Cross-account and revoked-role tests pass for APIs, report downloads, background jobs, and cached views. Migrations and restore procedures are rehearsed. No unresolved defect threatens tenant data or existing customer journeys.
- **Monitoring and spend:** Each enabled provider passes staging checks. Duplicate jobs, incomplete runs, budget races and uncertain call outcomes have tested handling. Verify the proposed target of 95% of scheduled runs starting within 15 minutes and a 95th-percentile aggregate dashboard read below 1 second under the tested beta load.
- **Billing:** Hosted checkout, reconciliation, renewals, payment failures, cancellation and reactivation pass in Stripe test mode. Confirm live configuration matches approved prices and application entitlements before accepting live subscriptions.
- **Evidence and reports:** Customers can inspect baseline questions, sources, score coverage and sample dates. Incomplete or incompatible data does not mislead or trigger movement alerts. Reports and delivery jobs recover safely from retry.
- **Operations:** Record the actual restore and replay results against the proposed 24-hour recovery point and 4-hour recovery time. Have a named owner for the pilot, provider bills, billing reconciliation, and incident response. Approve and document spend, enrollment and rollback switches.

Close a ticket when its acceptance checks are recorded, the relevant automated or repeatable manual tests pass, and schema/API/operational changes are documented. Review P0 dependencies each sprint. If capacity slips, reschedule P1 work and replan the cohort size and release date around the remaining P0 checks.

### Traceability to technical specification stories

| Source story | MVP tickets |
|---|---|
| BP-01 · Business and tenant access | MVP-03, MVP-04, MVP-06, MVP-29 |
| BP-02 · Versioned questions | MVP-07 |
| BP-03 · Correct schedule slots | MVP-08, MVP-09, MVP-31 |
| BP-04 · Retry and recovery | MVP-09, MVP-12, MVP-14 |
| BP-05 · Usage and spend limits | MVP-11, MVP-14, MVP-30 |
| BP-06 · Valid trends | MVP-17, MVP-21 |
| BP-07 · Competitor and citation evidence | MVP-16, MVP-18, MVP-21 |
| BP-08 · Reports and downloads | MVP-26, MVP-29 |
| BP-09 · Evidence-backed alerts | MVP-27, MVP-29 |
| BP-10 · Subscription management | MVP-15, MVP-22, MVP-23, MVP-29 |
| BP-11 · Access after cancellation | MVP-24, MVP-29 |
| BP-12 · Restore and replay | MVP-28, MVP-31 |

### Post-MVP backlog · P2

Complete the eight-week beta even if its last runs fall beyond day 90. Review coverage, scoring usefulness, per-account costs and support load before expanding enrollment. Follow the technical roadmap for deeper competitor discovery, citation overlap and industry benchmarks in days 91–120. Add recommendations and approved remediation retests in days 121–150 (BP-13). Add multi-client agency administration, white-label reports, and WordPress integration in days 151–180 (BP-14). Keep advanced and agency tiers disabled until their usage limits and approval checks are complete.
