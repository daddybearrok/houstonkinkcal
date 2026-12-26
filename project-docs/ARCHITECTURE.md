# HKC 2.0 architecture — proposed implementation

Confirmed hosting: Mac Mini + Vercel + Neon + GitHub. FullCalendar public UI, native macOS/Python worker retaining Playwright where authorized. Houston-first, community-scoped. New dedicated domain, legacy URL retained. One complete launch. Budget target <$10/month.

```mermaid
flowchart TD
  FB[Authorized Facebook event discovery / ICS exports] --> Worker[Mac Mini Python worker]
  ICS[Authorized external ICS feeds] --> Worker
  Worker --> Local[Durable local SQLite outbox]
  Local --> DB[(Neon PostgreSQL)]
  DB <--> App[Vercel Next.js application]
  App --> Web[Public calendar and directories]
  App --> Feed[Public and tokenized ICS endpoints]
  Admin[Authenticated admin / organization portal] <--> App
  App --> Queue[Typed collection jobs in Neon]
  Queue --> Worker
  Feed --> Bridge[Legacy GitHub Pages static feed mirror]
  DB --> Backup[Encrypted independent backup]
```

The web tier is never dependent on the Mac being online. Data ingestion commits a validated transaction per source; readers serve last committed state. No inbound ports to Mac; use TLS to DB and authorized source endpoints. Keep production feed bridge isolated from application deployments.

## Components and boundaries
| Layer | Responsibilities / candidate implementation |
|---|---|
| Web | Next.js/TypeScript App Router; SSR public routes, accessible responsive FullCalendar, separate admin/portal routes, server-side authorization and validated query filters. Tailwind + shadcn/ui candidates. |
| Data | Neon; migration authority versioned SQL generated/reviewed via Drizzle candidate. Pooled connections for Vercel; scoped connection for worker; separate least-privilege migration role. |
| Worker | Reuse existing Python collection after audit, adapters for FB page, FB single, external ICS. Normalize, stage, classify, reconcile, queue, log, retry; SQLite durable outbox proposed. |
| Auth | Better Auth candidate with verified email/password and optional TOTP/recovery codes, no OAuth. Application-level scope checks, private server session. |
| Media | Store only authorized non-explicit content, validated images; separate public asset and private claim-evidence storage. No hotlinking prohibited material. Vercel Blob candidate. |
| Notifications | DB-backed durable outbox with retry/de-duplication, neutral transactional emails; provider interface (Resend candidate only). |
| Metrics | Aggregate first-party event and subscription counts, minimum aggregation thresholds; no advertising logs or unique-profile analytics. |
| Bridge | Keep existing exact GitHub Pages endpoint with validated public master ICS export. Use separately managed publication branch/artifact; migration gate to validate actual Pages mechanics. |

## Proposed monorepo
Keep existing docs/website paths intact while production uses them. Foundation documentation lives under project-docs/ to avoid changing the GitHub Pages publication directory; detailed private audits remain outside this public repository. Do not migrate docs/production into legacy/ before approval. Use web/, collector/, database/migrations/, infrastructure/macos/, infrastructure/scripts/, tests/, project documentation and .github/workflows. Root Vercel project at web/. Replace one-line readme.md carefully on case-insensitive Mac.

## Routes
- Public: /, /calendar, /events/[id-or-slug], /organizations, /organizations/[slug], /venues/[slug], /subscribe, /submit, /report, /policies/*
- Feed: /feeds/all.ics, /feeds/org/[slug].ics, optionally /feeds/category/[slug].ics, /feeds/custom/[token].ics; downloadable single-event ICS. All serve stable UID and revision semantics. Existing legacy path remains separately hosted.
- Private: /account, /subscriptions/manage/[token], /portal, /admin/{events,organizations,venues,classification,moderation,sources,collector,logs,users,subscriptions,audit,settings}.
- API: bounded date-window occurrence queries, typed queue submission, verified claims and workflows, authentication endpoints. Private routes cannot be crawled or shared-cached. Public event SEO includes approved social preview; no private-token URLs in previews, analytics, logs or referrers.

## Runtime contracts
Dates: per-community IANA TZ (Houston America/Chicago), explicit UTC instants and original local values as appropriate; date-only values separate, exclusive end. Recurrence series and exceptions are first-class. Render bounded occurrence windows; preserve series in feeds. Category memberships and host/co-host filters use set intersections: OR within selected dimension, AND across active dimensions; dynamic all means no restriction, including new tags/orgs. Treat missing category as uncategorized; define behavior when no selection in UI and tests.

Cache public feed by canonical publication revision, with ETag and conditional GET; private token feeds must avoid shared cache and log exposure. Efficient queries, pagination, indexed joins and bounded recurrence expansion. Outbox sync is idempotent; retries never duplicate events or count absences repeatedly. No continuous heartbeat. Poll/claim typed jobs with bounded frequency that respects Neon usage; prefer Vercel cron or independent monitor for overdue runs only after provider eligibility confirmation, or Mac-driven alert outcomes and a scheduled independent watchdog.

## Environments and service constraints
Local test with synthetic fixtures, isolated Neon dev/preview data and production database. Protect preview access; no production copying or email by default. Explicit reviewed migrations. Before provisioning, validate use case and budget (BUDGET.md), repo production publishing constraints and local source behavior. Vercel scraper prohibition further supports local-only collection. No production deploy or paid resource without approval.
