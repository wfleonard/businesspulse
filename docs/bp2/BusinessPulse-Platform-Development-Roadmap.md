# BusinessPulse Platform Development Roadmap and Recurring Revenue Plan

**BusinessPulse.app — Continuous AI Visibility Intelligence Platform**

*Source: “HeyCatch review.” Static tables preserve the available widget data. Where the chat export omitted widget details, the additions are labeled as illustrative examples or reconstructions.*

## 1. Strategic objective

Transform BusinessPulse from a one-time AI visibility assessment and website remediation service into a subscription-based SaaS platform that continuously monitors, measures and improves how businesses appear in AI-generated answers.

The fundamental question BusinessPulse should answer for its customers is:

**When potential customers ask AI for a product, service or business recommendation, are they recommending you or your competitors?**

The existing BusinessPulse free snapshot, $100 comprehensive report and $500 remediation service can become the customer acquisition funnel for the subscription platform.

The objective is to convert one-time customers into long-term subscribers by giving them measurable evidence of their AI visibility performance.

## 2. Platform architecture

I would build BusinessPulse around eight interconnected modules, reusing your existing AI assessment functionality wherever possible.

### BusinessPulse Intelligence Platform

The multi-tenant platform stores historical results, metrics, trends and recommendations in a central intelligence database. The dashboard and automated reports give customers access to that history.

| Module | Role |
|---|---|
| Business profiles | Store tenant-scoped businesses, markets, competitors and monitoring settings |
| Prompt intelligence | Maintain baseline buyer questions and new discovery questions |
| AI monitoring | Schedule provider requests, store raw responses and record API cost |
| Visibility scoring | Extract mentions, recommendations and citations, then calculate historical scores |
| Competitor intelligence | Identify competing businesses and track their visibility |
| Citation intelligence | Identify recurring sources and coverage gaps |
| Optimization | Prioritize recommendations, record approved changes and measure results after retesting |
| Dashboard and reporting | Present trends, apply subscription access and deliver reports and alerts |

*Static reconstruction based on the development steps below. The original module graphic did not export its labels.*

## 3. Step-by-step development plan

### Step 1 — Establish persistent business profiles

Currently, a customer may visit BusinessPulse, enter a website and receive an assessment. The new platform needs to maintain an ongoing intelligence profile for each customer.

Store the following information:

- Business name, domain and alternative brand names.
- Industry and business classification.
- Products and services.
- Geographic service areas.
- Target customers.
- Primary competitors.
- Customer buying questions.
- AI platforms to monitor.
- Monitoring frequency.
- Historical assessment results.

Each business should have a unique identifier and be associated with a customer account. Support multiple businesses per account to accommodate marketing agencies.

### Step 2 — Build the prompt intelligence engine

This is one of the most important components of the entire platform.

Instead of generating completely new questions for every assessment, establish a persistent library of buyer questions that can be repeatedly tested.

For example, using Primos Maternos as a test business:

| Prompt category | Example buyer question |
|--------|--------|
| Product discovery | Where can I buy an authentic Our Lady of Guadalupe canvas print? |
| Price | Where can I buy a Guadalupe canvas print under $100? |
| Authenticity | Where can I find certified reproductions of the original tilma? |
| Recommendations | Who sells high-quality Our Lady of Guadalupe prints? |
| Commercial | Where can Catholic churches purchase Guadalupe artwork? |
| Comparison | What are the best religious canvas print suppliers? |

Every prompt should have a category, geographic context, buying intent, priority weight and monitoring schedule.

Maintain a fixed set of baseline questions for historical comparison while periodically introducing new discovery questions.

### Step 3 — Create the automated AI monitoring engine

Develop a background processing service that automatically submits questions to supported AI platforms.

**OpenAI**

ChatGPT-related search capabilities

[API documentation](https://platform.openai.com/docs)

**Anthropic**

Claude with web search

[API documentation](https://docs.anthropic.com)

**Google**

Gemini with search grounding

[API documentation](https://ai.google.dev)

**Perplexity**

Search-enabled AI responses

[API documentation](https://docs.perplexity.ai)

For every AI response, capture the complete answer, business mentions, recommendations, competitor mentions, citations, source URLs, model version, search configuration, execution date, token usage and API cost.

An important technical distinction: API-generated answers are not necessarily identical to answers customers receive in the consumer versions of ChatGPT, Claude or Gemini. BusinessPulse should disclose its testing methodology and describe results as sampled AI visibility rather than guaranteed consumer search rankings.

### Step 4 — Design the intelligence database

Given your experience with Python, PHP, MySQL and Ubuntu servers, you could initially build this using your existing technology stack without introducing unnecessary infrastructure.

Suggested MySQL database tables:

| Table | Purpose |
|--------|--------|
| `accounts` | Customer accounts |
| `users` | Customer users and permissions |
| `businesses` | Business profiles |
| `business_domains` | Domains and brand aliases |
| `competitors` | Competitor profiles |
| `prompts` | Persistent buyer questions |
| `prompt_categories` | Search intent classification |
| `ai_providers` | AI platform configurations |
| `monitoring_jobs` | Scheduled monitoring tasks |
| `monitoring_runs` | Assessment execution records |
| `ai_responses` | Raw AI responses |
| `ai_mentions` | Extracted business mentions |
| `ai_citations` | Extracted citation URLs |
| `visibility_scores` | Historical visibility metrics |
| `website_audits` | Technical website assessments |
| `recommendations` | Optimization recommendations |
| `remediation_tasks` | Website improvement tracking |
| `alerts` | Customer notifications |
| `subscriptions` | Subscription records |
| `api_usage` | API usage and costs |
| `reports` | Generated customer reports |

Every customer-owned record should be associated with a tenant or business identifier to enforce data isolation.

Store raw responses separately from extracted intelligence so that historical results can be reprocessed when you improve your analysis algorithms.

### Step 5 — Develop the BusinessPulse Visibility Score

Create a proprietary, explainable scoring system that customers can track over time.

I would call it the **BusinessPulse AI Visibility Index (AVI)**.

### AI Visibility Index worked example

The proposed formula is `AVI = 0.30M + 0.25R + 0.20C + 0.15P + 0.10A`. The component labels and scores below are illustrative because the original slider settings were unavailable.

| Component (0–100) | Weight | Example score | Weighted points |
|---|---:|---:|---:|
| M — Brand mentions | 30% | 80 | 24.0 |
| R — Recommendations | 25% | 60 | 15.0 |
| C — Citations | 20% | 55 | 11.0 |
| P — Prominence in answers | 15% | 70 | 10.5 |
| A — Accuracy of business information | 10% | 90 | 9.0 |
| **Example AVI** | **100%** | | **69.5 / 100** |

These are proposed initial weights, not an established industry standard. They should be validated using real customer results.

Track the index independently for each AI platform, prompt category and geographic market. Include sample sizes and testing variability so customers can distinguish meaningful improvements from normal AI response fluctuations.

### Step 6 — Build the customer intelligence dashboard

The dashboard should be the primary reason customers continue paying their monthly subscription.

The following is an illustrative dashboard using simulated data.

#### BusinessPulse AI Visibility Intelligence Dashboard

*Primos Maternos demo data · six-month view*

**AI visibility trend (0–100)**

| Month | Primos Maternos | Leading competitor |
|---|---:|---:|
| Jul | 28 | 65 |
| Aug | 35 | 67 |
| Sep | 43 | 65 |
| Oct | 58 | 70 |
| Nov | 64 | 71 |
| Dec | 72 | 73 |

---

**Visibility by AI platform (illustrative values)**

| AI platform | Example AVI |
|---|---:|
| ChatGPT | 76 |
| Claude | 68 |
| Gemini | 74 |
| Perplexity | 70 |

The original export omitted platform-level values. These figures illustrate the proposed breakdown.

---

**AI recommendation share of voice**

| Business | Recommendation share |
|---|---:|
| Your business | 32% |
| Competitor A | 28% |
| Competitor B | 22% |
| Competitor C | 12% |
| Other | 6% |

---

**Recent intelligence alerts**

**New AI recommendation detected**

ChatGPT recommended your business for a monitored buying question.

**Competitor gaining visibility**

Competitor A appeared in five additional monitored responses.

**New citation opportunity**

Three frequently cited industry websites do not mention your business.

### Step 7 — Develop competitor intelligence

BusinessPulse should automatically identify competitors that appear in AI responses, including competitors the customer may not know about.

Monitor:

- Competitor mention frequency.
- Competitor recommendation frequency.
- Relative share of voice.
- Questions competitors dominate.
- AI platforms where competitors outperform the customer.
- Sources AI uses when recommending competitors.
- Changes in competitor visibility.

For example:

| Business | Previous AVI | Current AVI | Change |
|--------|--------|--------|--------|
| Your business | 58 | 72 | +14 |
| Competitor A | 70 | 73 | +3 |
| Competitor B | 64 | 61 | −3 |
| Competitor C | 42 | 48 | +6 |

*Illustrative results.*

This provides customers with a compelling reason to monitor BusinessPulse regularly.

### Step 8 — Build citation intelligence

Citation intelligence could become one of BusinessPulse's most valuable competitive advantages.

Determine which websites AI platforms repeatedly reference when answering industry-specific questions.

#### Example citation intelligence report

The original export omitted the source counts. This example uses simulated frequencies across 40 monitored responses.

| Source type | Responses citing source | Mentions the business? |
|---|---:|---|
| Industry directory | 12 of 40 | No |
| Trade association resource page | 8 of 40 | No |
| Business website | 4 of 40 | Yes |

BusinessPulse can then recommend specific actions, such as obtaining legitimate industry directory listings, improving product descriptions, publishing authoritative content, correcting inconsistent business information and addressing content gaps.

This moves BusinessPulse beyond simply reporting visibility into identifying how visibility might be improved.

### Step 9 — Develop the continuous optimization engine

This is where BusinessPulse could differentiate itself from monitoring-only competitors.

Each recommendation should have a description, supporting evidence, estimated impact, implementation difficulty, priority, status and post-implementation results.

Examples of remediation actions include:

| Recommendation | Priority |
|--------|--------|
| Correct inconsistent business information | Critical |
| Add relevant Organization or LocalBusiness schema | High |
| Create missing service-specific pages | High |
| Improve content addressing buyer questions | High |
| Correct website crawlability issues | High |
| Strengthen relevant third-party citations | Medium |
| Improve author and company credentials | Medium |
| Improve internal linking | Medium |

Initially, keep remediation human-approved. Eventually, develop a WordPress plugin that allows customers to approve and implement selected recommendations directly from BusinessPulse.

### Step 10 — Create automated reports and alerts

Customers should receive useful intelligence even when they do not log into the platform.

| Notification | Frequency |
|--------|--------|
| AI visibility executive summary | Weekly |
| Significant visibility changes | As detected |
| New competitor detected | As detected |
| New citation opportunity | As detected |
| Website technical issue | As detected |
| Comprehensive performance report | Monthly |
| Optimization recommendations | Weekly |
| Remediation effectiveness report | After retesting |

Every notification should explain what changed, why it matters and what the customer should do about it.

---

## 4. Recommended technical architecture

I would use a modular architecture built around technologies you already work with.

**BusinessPulse.app**

Customer portal · Dashboard · Account management

PHP / JavaScript / Chart.js

**Application API**

Python FastAPI · Authentication · Tenant isolation

**Task Scheduler**

Celery Beat / Cron

**Job Queue**

Redis / Celery

**MySQL / MariaDB**

Business profiles · AI intelligence · Historical data

**Stripe**

Subscription billing

**Email service**

Reports and alerts

Hosted on Ubuntu / Linode infrastructure

| Component | Recommended technology |
|--------|--------|
| Frontend | Existing PHP/JavaScript application |
| Dashboard charts | Chart.js |
| Backend intelligence | Python |
| REST API | FastAPI |
| Database | MySQL 8 or MariaDB |
| Background processing | Celery |
| Queue and caching | Redis |
| Website crawling | Scrapy / Playwright |
| Subscription billing | Stripe Billing |
| PDF reporting | ReportLab |
| Web server | Apache or Nginx |
| Deployment | Docker Compose |
| Hosting | Linode |
| Error monitoring | Sentry |
| Source control | GitHub |

There is no need to introduce Kubernetes or a complex microservices environment during the initial development phase.

## 5. Subscription pricing strategy

Keep the existing BusinessPulse offerings and add four recurring subscription levels.

| Existing offer described in the source | Price | Billing |
|---|---:|---|
| Pulse Snapshot | $0 | Free |
| Pulse Audit, comprehensive report | $100 | One-time |
| Pulse Optimize, website remediation | $500 | One-time |

The roadmap export omitted the subscription cards. The $49, $99 and $299 price points come from the earlier BusinessPulse comparison in the same chat. The $199 tier is an illustrative fourth option drawn from the marketing plan's subscription scenarios. Tier scope is illustrative.

| Proposed subscription | Monthly price | Example scope |
|---|---:|---|
| Pulse Monitor | $49 | One business, core visibility monitoring and a monthly report |
| Pulse Professional | $99 | One business, weekly monitoring, competitor and citation tracking, and alerts |
| Advanced monitoring | $199 | More monitored questions, more frequent testing or additional markets |
| Pulse Agency | $299 | Multiple businesses, centralized management and white-label reporting |

Validate prices and usage limits against actual API costs, support needs and beta-customer demand.

Additional revenue opportunities include extra monitored questions, additional businesses, higher monitoring frequency, custom industry reports, website remediation and managed AEO optimization services.

## 6. API costs and profitability

API consumption will be one of the most important factors in determining subscription profitability.

Every monitored question generates a separate request for each AI provider, potentially followed by additional analysis requests.

### BusinessPulse SaaS profitability calculator

The original calculator's selected values were unavailable. This example uses 100 customers, the roadmap's $99 average subscription and a four-run planning month.

| Input | Available choices or range | Example |
|---|---|---:|
| Paying customers | Adjustable | 100 |
| Average monthly subscription | Adjustable | $99 |
| AI platforms | 1–4 | 4 |
| Monitoring frequency | Monthly, weekly, twice weekly or daily | Weekly (4 runs/month) |
| Blended cost per AI test | Adjustable | $0.04 |
| Monthly infrastructure | Adjustable | $300 |
| Monitored questions per customer | 5–100 in increments of 5 | 20 |
| Repeated samples per question per platform | 1–3 | 1 |
| Payment processing | Illustrative rate per monthly subscription charge | 3% + $0.30 |

| Output | Calculation | Worked example |
|---|---|---:|
| Monthly recurring revenue (MRR) | 100 × $99 | $9,900 |
| Annual recurring revenue (ARR) | $9,900 × 12 | $118,800 |
| Monthly AI tests | 100 × 20 × 4 platforms × 4 runs × 1 sample | 32,000 |
| Monthly API costs | 32,000 × $0.04 | $1,280 |
| Infrastructure | Monthly estimate | $300 |
| Estimated payment processing | ($9,900 × 3%) + (100 × $0.30) | $327 |
| Total modeled expenses | $1,280 + $300 + $327 | $1,907 |
| Monthly contribution before labor and other expenses | $9,900 − $1,907 | $7,993 |
| Modeled contribution margin | $7,993 ÷ $9,900 | 80.7% |

For monthly budgeting, use the actual scheduled run count. Repeated samples and extra analysis calls should be counted in usage or included in the blended cost per test.

Planning assumptions only. Excludes development labor, support, marketing, taxes, additional data services and other operating expenses. API pricing must be validated through actual usage.

I would implement API cost tracking from the first day of development. Every monitoring job should record its actual cost and attribute it to the appropriate customer.

## 7. Revenue potential

Assuming an average subscription value of $99 per month, excluding remediation and other service revenue:

Projected annual recurring revenue by customer count

| Customers | Monthly revenue | Annual recurring revenue |
|--------|--------|--------|
| 25 | $2,475 | $29,700 |
| 50 | $4,950 | $59,400 |
| 100 | $9,900 | $118,800 |
| 250 | $24,750 | $297,000 |
| 500 | $49,500 | $594,000 |
| 1,000 | $99,000 | $1,188,000 |

These figures represent revenue scenarios, not sales forecasts or profit projections.

## 8. Development roadmap — 180 days

Assuming the existing BusinessPulse assessment engine is reusable, I would target an initial commercial release within 90 days, followed by advanced intelligence capabilities.

### Six-month development roadmap

Days 1–90 cover the core MVP. Days 91–180 add competitive intelligence, optimization and expansion capabilities.

| Phase | Timeline | Deliverables |
|--------|--------|--------|
| Foundation | Days 1–30 | Database, accounts, persistent prompts, job scheduling |
| Intelligence | Days 31–60 | AI monitoring, response extraction, scoring, historical data |
| Commercial MVP | Days 61–90 | Dashboard, Stripe, alerts, reports, beta customers |
| Competitive intelligence | Days 91–120 | Competitor tracking and citation analysis |
| Optimization | Days 121–150 | Recommendation engine and remediation tracking |
| Expansion | Days 151–180 | Agency portal, white-label reports, WordPress integration |

## 9. Use existing businesses as beta customers

You have the advantage of being able to test BusinessPulse against several very different business models.

| Test business | Market segment |
|--------|--------|
| PrimosMaternos.com | E-commerce and religious products |
| MuniHub.com | Financial services and specialized B2B |
| Identity Co-Analyst | Enterprise software and IAM |
| AtlanticWatch.org | Nonprofit, local events and recruitment |
| Saxon Enterprises | IT consulting and professional services |

Run weekly monitoring across these businesses for at least eight weeks. Establish baseline scores, implement website improvements, retest and document the results.

These can become case studies for marketing BusinessPulse, provided the results are presented accurately and improvements are not automatically attributed to remediation without sufficient evidence.

## 10. Initial development checklist

### MVP implementation checklist

The original checklist items were unavailable in the export. These 18 tasks are reconstructed from the roadmap.

- [ ] Map the existing assessment engine and identify reusable code and data.
- [ ] Create customer accounts and define user permissions.
- [ ] Enforce tenant scoping for business profiles and customer data.
- [ ] Store business domains, brand aliases, services, markets and competitors.
- [ ] Build a persistent library of buyer prompts and baseline questions.
- [ ] Implement scheduled weekly monitoring and the job queue.
- [ ] Integrate supported AI providers and record model and search settings.
- [ ] Store raw responses and test metadata for reprocessing.
- [ ] Extract business mentions, recommendations, competitor mentions and citations.
- [ ] Capture token usage and API costs for every job and attribute them to a customer.
- [ ] Calculate the initial AVI and store historical results.
- [ ] Implement comparative visibility and citation tracking.
- [ ] Build the dashboard for trends and provider-level breakdowns.
- [ ] Create weekly summaries, alerts and monthly reports.
- [ ] Connect Stripe Billing and apply subscription access.
- [ ] Publish the testing methodology and document sampling variability.
- [ ] Onboard beta businesses and establish baseline scores.
- [ ] Run the eight-week beta, retest approved improvements and review results and costs.

## 11. Long-term product positioning

I would organize BusinessPulse into five branded product offerings.

| Product | Purpose |
|--------|--------|
| **Pulse Snapshot** | Free AI visibility assessment |
| **Pulse Audit** | Comprehensive AI visibility analysis |
| **Pulse Monitor** | Continuous AI visibility monitoring |
| **Pulse Optimize** | Website remediation and ongoing optimization |
| **Pulse Agency** | White-label multi-client intelligence platform |

All five products would share the same underlying intelligence engine and historical database.

The long-term value of BusinessPulse will not simply be its ability to call four AI APIs. Competitors can easily replicate that functionality.

Its defensible value will come from accumulating historical intelligence across businesses, industries, geographic markets, buyer questions, citation sources and optimization outcomes. Over time, that data could enable BusinessPulse to develop industry benchmarks and evidence-based optimization recommendations.

---

## 12. What I would build first

Before adding marketing automation capabilities from HeyCatch, I would concentrate development on five core capabilities:

1. Persistent buyer questions.
2. Automated weekly AI monitoring.
3. Historical AI visibility scoring.
4. Competitor and citation tracking.
5. Subscription billing.

Those five capabilities establish the foundation for recurring revenue without requiring a complete redevelopment of BusinessPulse.

**Proposed product positioning:**

> **BusinessPulse — Continuous AI Visibility Intelligence**
>
> **Know who AI recommends. Make sure it's you.**

Continuously monitor how ChatGPT, Claude, Gemini and Perplexity discover, describe and recommend your business. Understand your competitors, uncover citation opportunities and improve your visibility in the new era of AI-powered search.

---

**Monitor. Analyze. Optimize. Measure.**

The next development deliverable should be a **BusinessPulse 2.0 Technical Requirements and System Architecture Specification**, including the MySQL database schema, Python monitoring services, API endpoints, dashboard requirements, Stripe integration, security requirements and individual development user stories.

I have deliberately based this roadmap on extending your existing product rather than replacing it. However, I have not inspected your current source code or database schema, so the proposed architecture, development timeline, pricing and scoring methodology need to be reconciled with what you have already implemented before development begins.
