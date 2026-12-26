# Navigation and layout plan

**Written:** December 26, 2026 · for Bill Leonard · to be built by Opus 5.6

**Goal:** make the admin dashboard and the customer account easy to move around in.
This is a reorganization. No feature is added or removed, no database change is needed,
and no server action changes what it does.

**Status:** approved December 26, 2026. Bill approved the recommended answer to each of D1–D5 below; build U1 to U6 in order.

## 1. What's confusing today

### Admin dashboard (`/dashboard/*`)

| # | Problem | Where |
|---|---|---|
| A1 | The menu uses internal names. "Leads" is free snapshots, "Pulse" is client businesses, "Panels" is industry question libraries, "Email" is outreach. "Dashboard" isn't a page: it redirects to Leads | `src/app/dashboard/layout.tsx`, `src/app/dashboard/page.tsx` |
| A2 | There is no home page. Nothing says what needs attention: runs in progress, briefs waiting, fix requests to quote, access requests, new scan requests | none exists |
| A3 | The Pulse page stacks five unrelated tables: Businesses, Runs, Monitor waitlist, Fix requests, Orders (409 lines) | `src/app/dashboard/pulse/page.tsx` |
| A4 | A business page is one long scroll: Monitoring (schedule form and runs table), Question panel (the full editor, 96 questions for cticorp.com), Free snapshot questions, Brief, Pages read. Reaching the brief means scrolling past every question | `src/app/dashboard/pulse/[businessId]/page.tsx`, `monitoring-card.tsx` |
| A5 | Actions on a run are small text links stacked in one table cell: Answers, Fix report, Write fix report, Rescore, Cancel | `monitoring-card.tsx` lines 185–235 |
| A6 | A business has no visible status. To know whether the brief is confirmed, questions are approved, monitoring is on, and a fix report is shared, the admin reads four cards | business page |
| A7 | The menu doesn't show which section is open. Back links say only "Pulse" or "Leads" | layout and each page |
| A8 | A prospect (snapshot lead) and a client business are separate worlds. The business page links to its last snapshot; the lead page doesn't link to the business | `dashboard/aeo/[runId]/page.tsx` |
| A9 | Some report links open a new tab and some don't | `dashboard/pulse/page.tsx` lines 238, 387 vs. `monitoring-card.tsx` |

### Customer account (`/account/*`)

| # | Problem | Where |
|---|---|---|
| C1 | Signed-in customers get the marketing header (Resources, Pulse, Free snapshot). There is no account menu | `src/components/site/PublicHeader.tsx` |
| C2 | `/account` is a column of up to seven cards in a fixed order. It doesn't say what to do next | `src/app/account/page.tsx` |
| C3 | The visibility dashboard, the main thing a subscriber comes for, is a text link inside a card near the bottom | `account/page.tsx` "AI visibility" card |
| C4 | Reports open in two different layouts (`/report/[id]` for snapshots, `/account/reports/[id]` for paid reports) and there's no reports page | `account/page.tsx` "Your reports" |
| C5 | Nine different status banners are driven by query parameters, each hand-written | `account/page.tsx` lines 80–115 |

### Words (both sides)

The same thing has several names, and one name means several things.

| Thing | Names in use today |
|---|---|
| The free 20-question check | Free snapshot, Lead, Scan request, Prospect snapshot, Request |
| The $100 one-time report | Pulse, Pulse report, AI search report, Report |
| A scheduled re-test | Monitoring run, Monitor run, Run, Check, Slot |
| The subscriber's results page | AI visibility, Visibility dashboard, "your dashboard" |
| A business's own questions | Question panel, Panel, Report questions |
| A shared industry question set | Panel, Industry panel |
| What Claude read from the website | Brief, "What we found on your site" |

### Checked on the live site (December 26, signed in as admin, nothing changed)

| # | Finding | Measured |
|---|---|---|
| L1 | The cticorp.com business page is far too long | 12,551px tall at 1280px wide (about 14 screens), 411 form fields; the Question panel alone is about 11,000px. The Brief starts about 12 screens down |
| L2 | Narrow windows break the layout. The app's own browser pane is 560px wide | Menu items collide ("Users" touches "Your account"), the page scrolls sideways, the Businesses table cuts off at "Brief", the checks table headings run together ("StatusCited"), and question text fields shrink to about 20 characters |
| L3 | Checks and reports are counted in different places | cticorp.com shows **0** under Runs on the Pulse page although it has a $12.20 check; the Runs table lists only $100 report runs. The only action in that row is "Start Pulse run" |
| L4 | The customer's report list shows a check an admin canceled before it started | Primos Maternos: "AI search report · Dec 24, 2026 · Didn't finish" |
| L5 | One page uses two or three names for the same thing | `/account`: a "Pulse report" card above a list of "AI search report" rows. Fix report page: browser tab "Pulse report", label "Visibility and fix report", heading "AI search report" |
| L6 | "Dashboard" means two things for an admin on `/account` | The header's "Dashboard" is the admin area; the card's "Open your dashboard" is the customer's visibility page |
| L7 | The schedule form always shows both "Weekday (weekly)" and "Day of month (monthly)" | `monitoring-card.tsx` |
| L8 | Users doesn't show which business a customer owns | `/dashboard/users` |
| L9 | The customer visibility page has seven sections and no way to jump between them | 3,611px tall |

What already works and should be kept: the fix report's toolbar (Back to the business,
"Not shared: only admins can see this", Print, Share with client), the assistant and date
filters on the visibility page, and the Users and Outreach pages at desktop width.

## 2. Decisions for Bill

**Approved December 26, 2026:** the Recommended column, for all five. D4 means the admin URLs stay as they are.

| # | Decision | Recommended | Alternative |
|---|---|---|---|
| D1 | Admin menu names | **Home · Prospects · Clients · Question libraries · Outreach · Users** | Keep Leads / Pulse / Panels / Email and only add Home |
| D2 | Name of a scheduled re-test | **"Check"** everywhere (customers already see it 55 times); "run" stays only in code | "Run" in admin, "check" for customers |
| D3 | Name of the $100 report | **"AI search report"** in the account and admin; "Pulse" stays as the product name on the public `/pulse` page | "Pulse report" everywhere |
| D5 | Checks canceled before they started (L4) | **Hide them from the customer's report list**; admins still see them | Keep showing them as "Didn't finish" |
| D4 | Admin URLs (`/dashboard/aeo`, `/dashboard/pulse`) | **Leave them.** About 30 files reference them and only admins see them | Rename to `/dashboard/prospects` and `/dashboard/clients` with redirects, as a last step |

## 3. Target layout

### 3.1 Words

One name per thing, used in menus, headings, buttons, and confirm messages.

| Thing | Admin | Customer |
|---|---|---|
| Free check | Free snapshot (a person who asked for one is a **prospect**) | Free snapshot |
| $100 report | AI search report | AI search report |
| Scheduled re-test | Check | Check |
| Results over time | Visibility | Visibility |
| Report on what to fix | Fix report | Fix report |
| A business's questions | Questions | Your questions |
| Industry question set | Question library | (not shown) |
| What Claude read | Business profile | Business profile |

### 3.2 Admin menu

```
BusinessPulse   Home  Prospects  Clients  Question libraries  Outreach  Users      Customer view · email · Sign out
```

- The open section is highlighted (`aria-current="page"`).
- Below 768px the menu wraps onto a second row or scrolls sideways; nothing overlaps
  and no item is hidden (L2). The account email hides first.
- "Your account" becomes "Customer view", so it's clear it leaves the admin area.

| Menu item | URL (unchanged) | Contents |
|---|---|---|
| Home | `/dashboard` | New page, section 3.3 |
| Prospects | `/dashboard/aeo` | Free snapshots and scan requests (today's Leads page) |
| Clients | `/dashboard/pulse` | Businesses only, with sub-tabs (section 3.4) |
| Question libraries | `/dashboard/panels` | Today's Panels page |
| Outreach | `/dashboard/email` | Today's Email page |
| Users | `/dashboard/users` | Unchanged |

### 3.3 Admin home (new)

One page answering "what needs me?" Read-only; every row links to the page where the
admin acts.

1. **Needs attention**, a list that shows only rows with a count above zero:
   - access requests waiting · scan requests not yet run
   - business profiles the client hasn't confirmed · question drafts waiting for approval
   - fix requests to quote, and paid ones to start
   - fix reports written but not shared
   - checks that failed in the last 7 days
2. **In progress:** checks and reports running now (auto-refreshes while any exist).
3. **Spend:** today against the daily cap; this month by business against each ceiling.
4. **Recent:** the last 10 finished checks and snapshots.

Reuse the queries behind the current pages. Put the counting in one new file,
`src/lib/admin/attention.ts`, with unit tests.

### 3.4 Clients section

`/dashboard/pulse` shows the Businesses table only. The other four tables move to their
own pages behind a tab row under the heading:

```
Clients                                                        [Add business]
Businesses · Checks · Fix requests · Orders · Waitlist
```

| Tab | URL |
|---|---|
| Businesses | `/dashboard/pulse` |
| Checks | `/dashboard/pulse/checks` (new) |
| Fix requests | `/dashboard/pulse/fixes` (new; detail stays at `/dashboard/pulse/fix/[fixId]`) |
| Orders | `/dashboard/pulse/orders` (new) |
| Waitlist | `/dashboard/pulse/waitlist` (new) |

The Checks tab lists **both** scheduled checks and $100 report runs in one table, with a
Type column, so nothing is counted in one place and missing in another (L3). The
Businesses table counts both too.

Tables that don't fit scroll sideways inside their card (`overflow-x-auto`), so the page
itself never scrolls sideways (L2).

Fix requests and Waitlist show a count in the tab when something is waiting. The
Businesses table gains a **Status** column (see the status line below) in place of the
separate Brief and Runs columns.

Careful: `checks`, `fixes`, `orders`, and `waitlist` are static segments next to the
dynamic `[businessId]` segment. Confirm in the Next.js docs that static segments win,
and add a test or a manual check for each URL.

### 3.5 Business page

A shared header and tab row for every page under `/dashboard/pulse/[businessId]`, built
as a nested `layout.tsx`:

```
Clients › Commercium Technology Inc
cticorp.com + 2 more · identity security · No customer login            [Edit details]
Profile confirmed ✓ · 96 questions approved, 96 monitored ✓ · Monitoring off · Last check 5.8 · Fix report not shared

Overview · Visibility · Checks · Questions · Profile
```

| Tab | URL | Contents |
|---|---|---|
| Overview | `/dashboard/pulse/[id]` | The next step as one primary button (for example "Approve the questions" or "Share the fix report"), the schedule summary with "Check now", the last three checks, and the fix request if one is open |
| Visibility | `/dashboard/pulse/[id]/visibility` (exists) | What the customer sees. Label it "This is the customer's view" |
| Checks | `/dashboard/pulse/[id]/checks` (new) | The schedule form and the full checks table, from `monitoring-card.tsx`. Show Weekday only for weekly and Day of month only for monthly (L7). "Start a $100 report run" moves here from the Businesses table |
| Questions | `/dashboard/pulse/[id]/questions` (new) | The question editor, then the free snapshot questions. In the editor, each question's text takes the full row width and its type, Monitor, and Drop controls sit on a second line below 768px (L2). Keep "Tick Monitor on all", "Untick all", and the Show filter fixed at the top while scrolling |
| Profile | `/dashboard/pulse/[id]/profile` (new) | Business profile (today's Brief card), pages read, and the links to edit the profile and the business details. `brief` and `edit` stay as sub-pages |

**Status line.** One function, `businessStatus()` in a new `src/lib/admin/business-status.ts`,
returns the five steps (profile, questions, monitoring, last check, fix report) and the
next step. The header, the Overview tab, the Businesses table, and the admin home all use
it. Unit-test it.

**Check actions.** Each row in the checks table gets one "Open" link to the answers page
(`.../visibility/answers?run=`). That page gets an action bar for admins: Write fix
report or Open fix report, Rescore, and the cost. Cancel stays on the row for queued
checks. Keep every confirm message and cost warning.

**Server actions redirect** back to `/dashboard/pulse/[id]?notice=...` today. Each one
must return to the tab it was called from (`revalidatePath` and `redirect` calls in
`src/app/dashboard/pulse/actions.ts`).

**Prospect to client.** On a prospect's page (`dashboard/aeo/[runId]`), show "Client:
[business name]" when a business with the same domain exists, or "Add as a client",
which opens `/dashboard/pulse/new` with the name, website, and email filled in.

### 3.6 Customer account

A header of its own for `/account/*`, replacing the marketing header there:

```
[logo]   Overview · Visibility · Reports · Business            Dashboard (admins) · Sign out
```

Build it as `src/app/account/layout.tsx` with a new `AccountHeader`. Visibility shows
only when the business has checks (the existing `monitored` test). Report pages keep the
print styles; the header must not print.

| Tab | URL | Contents |
|---|---|---|
| Overview | `/account` | (1) One **next step** card: set up your business → review your profile → get your free snapshot → order a report → open your visibility. (2) The latest score, when checks exist, linking to Visibility. (3) An open fix offer or request. (4) The two most recent reports |
| Visibility | `/account/visibility` (exists) | Unchanged, apart from the header |
| Reports | `/account/reports` (new) | Every report, newest first, with type, date, and result. Ordering an AI search report (today's `PulseCard`) lives here |
| Business | `/account/business` (exists) | Business details, then the business profile with its "Review" link to `/account/brief` |

The "Open your dashboard" link becomes "See your visibility", so "Dashboard" in the
header means only the admin area (L6). On the visibility page, add a row of jump links to
its sections under the filters (L9).

**Next step.** One function, `nextStep()` in a new `src/lib/account/next-step.ts`, picks
the card from the same data the page loads today. Unit-test each state.

**Banners.** Replace the nine query-parameter banners with one `Notice` component and a
lookup table of messages. Keep the wording.

**Public copy.** Nothing here adds or changes text about subscriptions or prices. Follow
the `aeo-product-claims` rules, and keep everything subscription-related behind
`BP_MONITOR`.

## 4. Build order

Each step is one commit, deployable on its own, and leaves every existing URL working.

| Step | What | Main files | Done when |
|---|---|---|---|
| **U1** | **Names and menu.** New admin menu labels, highlighted section, "Customer view"; the word changes in section 3.1 across headings, buttons, and confirm messages; breadcrumbs in place of single back links | `dashboard/layout.tsx`, a new `AdminNav` client component, a new `Breadcrumbs` component, text in pages under `dashboard/` and `account/` | No old term from section 1 is left in user-visible text or browser tab titles (grep for each, L5); every page shows where it is; no overlap or sideways page scroll at 560px and 375px on any admin page (L2) |
| **U2** | **Business page tabs.** Nested layout with header, status line, and tabs; split the page into Overview, Checks, Questions, Profile; action bar on the answers page; actions return to their tab | `dashboard/pulse/[businessId]/layout.tsx` (new), `page.tsx`, `monitoring-card.tsx`, `actions.ts`, `lib/admin/business-status.ts` (new) | Every action available today is still reachable in two clicks from Overview; the question editor saves and approves as before |
| **U3** | **Clients tabs.** Split the five tables into five pages; Status column on Businesses | `dashboard/pulse/page.tsx`, four new pages, a shared `ClientsTabs` component | The Businesses page shows one table; counts show on Fix requests and Waitlist |
| **U4** | **Admin home.** The page in section 3.3 | `dashboard/page.tsx`, `lib/admin/attention.ts` (new) | Each row's count matches the page it links to |
| **U5** | **Customer account.** Account layout and header, new Overview, Reports page, Business page with the profile, one `Notice` component | `account/layout.tsx` (new), `components/account/AccountHeader.tsx` (new), `account/page.tsx`, `account/reports/page.tsx` (new), `lib/account/next-step.ts` (new) | A new customer, a snapshot-only customer, a report buyer, and a monitored customer each see the right next step |
| **U6** | **Loose ends.** Prospect-to-client link; report links behave the same everywhere (same tab, with a breadcrumb back); D4 URL renames only if Bill chose them | `dashboard/aeo/[runId]/page.tsx`, report pages, `dashboard/users/page.tsx` | Listed items done. Users shows each customer's business as a link (L8); canceled checks are hidden from customers if Bill chose D5 |

U2 comes before U3 and U4 because the business page is where most admin time goes, and
`businessStatus()` is needed by both later steps.

## 5. Rules for the build

- **Read the Next.js docs first** (`node_modules/next/dist/docs/01-app`), as `AGENTS.md`
  requires: nested layouts, how layouts receive `params`, static against dynamic
  segments, and `usePathname` for the highlighted menu item. Don't rely on memory.
- **Don't change behavior.** Server actions, access checks, queries, and email sending
  stay as they are. Every admin page still calls `requireAdmin()`, and every account page
  still checks ownership (`src/lib/aeo/report-access.ts`). A layout check alone isn't
  enough: keep the check in each page and action.
- **Keep every URL working.** Emails already sent link to `/account`,
  `/account/reports/[id]`, `/account/visibility`, and `/report/[id]`. Moved admin
  sections keep their old address or redirect.
- **Admin-only and private data.** The customer header and Overview must never show
  another business's data, unshared fix reports, or admin links to non-admins.
- **Accessibility.** Tabs are links in a `<nav>` with `aria-current`; the status line
  doesn't rely on color alone; menus work at 375px wide (wrap or scroll, no hidden items).
- **Tests.** Unit tests for `businessStatus()`, `attention.ts`, and `nextStep()`. Run
  jest, eslint, and tsc in parallel, then `next build`. Then check each step in a browser
  on localhost as an admin and as a customer, using seeded test accounts, at 1280px,
  560px, and 375px wide. Seed one business with about 100 questions to test long pages.
- **US English**, sentence-case headings, and the existing `Card` and `Button` components.
  No new UI library.
- **Git and deploy.** Commit each step and push with `git push origin aeo aeo:main`.
  Deploy only when Bill asks.

## 6. Not in this plan

- New features: M4 subscriptions, M5 emails and alerts, M6 launch (`docs/bp2/bp2-build-plan.md`).
- Public marketing pages (`/`, `/pulse`, `/resources`) and their header.
- A visual redesign: colors, fonts, and components stay.
- Several businesses per account (BP2-02, deferred).
