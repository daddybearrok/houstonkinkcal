# Initial foundation validation — 2026-12-26

Scope: initial development scaffold and migration 0001, not a production acceptance record. Synthetic fixtures only.

| Check | Evidence |
| --- | --- |
| Houston seed and safe defaults | Passed; no initial sources; events default draft; unauthorized activation rejected. |
| Community scope integrity | Passed; cross-community host and category associations rejected. |
| All-day dates | Passed; missing or non-later exclusive end rejected. |
| Recurrence storage | Passed; local wall time, TZID and RRULE retained; missing TZID rejected. |
| Occurrence exceptions | Passed; cancellation retained and recurrence identity uniqueness enforced. |
| Provenance | Passed; repeated snapshot/observation keys rejected, cross-source observation rejected, single canonical mapping per source identity enforced. |
| Application | TypeScript check and optimized Next.js build passed on Node 24. |
| HTTP smoke | Local landing page, legacy link, noindex, robots.txt disallow, and web-only liveness response passed. |

These six tests execute against a fresh PGlite PostgreSQL-compatible database. This does not establish Neon compatibility, full ICS expansion/serialization, application authorization, source reconciliation, accessibility, or production readiness. No production service or database was contacted by these tests. The development preview contains no actual event data. Test commands are documented in web/README.md. CI integration and live-service validation remain backlog items.

## Hosted development validation — 2026-12-26

- Dedicated HKC Vercel development project created under the existing account, with Vercel Authentication protecting all deployments. No deployment or repository auto-deployment enabled.
- Dedicated Neon database provisioned on the existing Free plan in the Washington, D.C. (iad1) region. Optional managed auth and realtime were not enabled. Only the HKC Preview environment is connected; integration-generated environment variables are marked sensitive (23 names verified without decryption). No existing application or production database was connected.
- Migration `0001_core_catalog.sql` (SHA-256: `104a3afe6010ebd1e2506a67bf04a13e150ecf415555c7d0c244fe972bc23bbd`) was executed against the empty development database using the Vercel SQL editor. The editor rejected the multi-statement prepared query; a read-only inspection confirmed the HKC schema did not exist. The unchanged DDL and seed body then executed atomically inside a single PostgreSQL DO block (replacing only BEGIN/COMMIT transport delimiters), and editor read-only mode was restored.
- Post-migration verification: PostgreSQL 18.7, 18 HKC base tables, 1 Houston community seed with the America/Chicago timezone, 0 collection sources, 0 events.
- Neon integration supplies pooled `DATABASE_URL` and unpooled `DATABASE_URL_UNPOOLED`. Both are currently preview-only integration credentials, not the eventual least-privilege runtime and migration roles. Before application database access or real imports, establish scoped runtime/worker credentials, a separate controlled migration credential (`DATABASE_MIGRATION_URL`), and review/remove unnecessary integration-generated credentials as appropriate. Local development connection, app-to-database query verification, CI, role-level access tests and migrations ledger remain pending.
- No production resources, collector behavior, public calendar or subscriber URLs changed. Service-policy eligibility and the complete operating budget remain release gates.

## Catalog access and migration runner — 2026-12-26

Migration 0002 establishes the NOLOGIN reader and worker role groups; the reader sees only active public communities through a security-barrier view, and the worker has no data grants. Login credentials are not included in the migration. An operator-only direct migration runner verifies strict ordering, SHA-256 history and target, takes a session advisory lock and records successful migrations transactionally. It supports a narrowly scoped, independently attested baseline for the already-applied empty development 0001. A separate read-only readiness endpoint refuses owner/direct credentials, checks the configured login, role membership, elevated privileges and raw-table grants, and confirms the Houston projection.

11/11 local tests passed, including denial of raw table reads/writes and schema creation, rejection of inadvertently over-granted readiness, no automatic baseline, tampered ledger rejection, migration rollback and unsafe runtime connection rejection. TypeScript and optimized application build passed. The automated tests use synthetic data and PGlite, not cloud credentials. Actual Neon 0002 execution, scoped login provisioning, cloud readiness and CI execution require separate verification. No authentication or user data implemented yet.
