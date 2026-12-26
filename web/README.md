# HKC web — development only

This is a Next.js/TypeScript development calendar. It serves a non-indexable preview with a link to the existing live calendar. The protected Preview uses a dedicated read-only Neon connection and fictional sample events; no live sources, accounts, worker commands, analytics, or subscriptions are connected.

Prerequisite: Node.js 20.9+ (tested with Node 24). From web/:

```sh
npm ci
npm run test
npm run typecheck
npm run build
npm run dev
```

The local migration test uses PGlite, a disposable PostgreSQL-compatible WASM database; it makes no network or production database calls. Check the migration on a separate Neon development project/branch before release. Set the Vercel root directory to web/ only when the provider and project are approved.

Use separate scoped pooled and direct migration connections for Neon after provisioning. No automatic production schema migration or paid service provisioning.

## Catalog readiness

`/api/health` is web-process liveness, not a database check. `/api/ready` returns a generic 503 unless a specifically configured pooled `hkc_catalog_login` can read the public Houston projection and passes its privilege checks. The endpoint never falls back to `DATABASE_URL` or a direct/migration connection, never includes credentials, and is available only in protected development deployments until the release review. No live database connection is required for tests or build.

For migrations, read `../database/README.md`; no database migration is executed by build, deployment, or CI. Authentication, authorization, email delivery, worker grants and subscriptions remain separate reviewable milestones.

## Working calendar preview

The calendar queries `/api/events?start=<ISO instant>&end=<ISO instant>` for the visible range (maximum 93 days). Migration 0003 exposes only published events through a read-only projection. Use `database/fixtures/calendar-demo.sql` only against a confirmed empty disposable development database; do not run it during deploy or against production.

Week (default), day, month and 30-day upcoming views use explicit America/Chicago display time. Organization, category, interest and venue filters apply to the selected date range; a selected value is preserved when the range changes. Common recurring events retain local wall time, and canceled or moved instances use their recurrence identity. `rdates` and `exdates` are arrays of ISO or basic ICS date/time strings in the series' value basis. Override schedule start/end must both be ISO instants for timed events or exclusive ISO dates for all-day events. Unsupported high-frequency patterns and malformed series are counted as needing review, not silently shifted. Full ICS ingestion and serialization remain upcoming.

## Legacy organization profiles

Migration 0004 exposes a read-only organization profile projection and HTTPS icon URL. `/api/organizations` returns active profiles with their ordered public links; raw source configuration and archived organizations remain inaccessible. Event host and co-host pills open the organization linktree, with an initial fallback if the org has no icon. The directory is searchable. The Subscribe Now link continues to the legacy subscriber landing page.

Run a local dry-run against the user-supplied legacy configuration:

```sh
node scripts/prepare-legacy-organizations.mjs /path/to/sources.json
```

It validates the profile fields (name, icon, color, description and labeled links), detects identity collisions and emits only counts; it does not import or expose event_sources. Real profiles will be imported during approved catalog migration. The separate `database/fixtures/organization-demo-links.sql` is only for the synthetic development catalog.
