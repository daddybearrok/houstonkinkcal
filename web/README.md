# HKC web — development only

This is a minimal Next.js/TypeScript development foundation. It serves a non-indexable preview with a link to the existing live calendar. No real events, authentication, worker commands, analytics, personal subscriptions, secrets, or production data are connected.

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

For migrations, read `../database/README.md`; no database migration is executed by build, deployment, or CI. Authentication, authorization, email delivery, worker grants and public event views remain separate reviewable milestones.
