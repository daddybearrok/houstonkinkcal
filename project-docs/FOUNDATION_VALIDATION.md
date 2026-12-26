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
- Dedicated Neon database provisioned on the existing Free plan in the Washington, D.C. (iad1) region. Optional managed auth and realtime were not enabled. Initially, only the HKC Preview environment was connected; integration-generated environment variables were marked sensitive (23 names verified without decryption). The connection was subsequently replaced with scoped credentials as recorded below. No existing application or production database was connected.
- Migration `0001_core_catalog.sql` (SHA-256: `104a3afe6010ebd1e2506a67bf04a13e150ecf415555c7d0c244fe972bc23bbd`) was executed against the empty development database using the Vercel SQL editor. The editor rejected the multi-statement prepared query; a read-only inspection confirmed the HKC schema did not exist. The unchanged DDL and seed body then executed atomically inside a single PostgreSQL DO block (replacing only BEGIN/COMMIT transport delimiters), and editor read-only mode was restored.
- Post-migration verification: PostgreSQL 18.7, 18 HKC base tables, 1 Houston community seed with the America/Chicago timezone, 0 collection sources, 0 events.
- Neon integration supplies pooled `DATABASE_URL` and unpooled `DATABASE_URL_UNPOOLED`. Both were initially Preview-only integration credentials, not the eventual least-privilege runtime and migration roles. Before application database access or real imports, establish scoped runtime/worker credentials, a separate controlled migration credential (`DATABASE_MIGRATION_URL`), and review/remove unnecessary integration-generated credentials as appropriate. At the initial checkpoint, local development connection, app-to-database query verification, CI, role-level access tests and migrations ledger remained pending.
- No production resources, collector behavior, public calendar or subscriber URLs changed. Service-policy eligibility and the complete operating budget remain release gates.

## Catalog access and migration runner — 2026-12-26

Migration 0002 establishes the NOLOGIN reader and worker role groups; the reader sees only active public communities through a security-barrier view, and the worker has no data grants. Login credentials are not included in the migration. An operator-only direct migration runner verifies strict ordering, SHA-256 history and target, takes a session advisory lock and records successful migrations transactionally. It supports a narrowly scoped, independently attested baseline for the already-applied empty development 0001. A separate read-only readiness endpoint refuses owner/direct credentials, checks the configured login, role membership, elevated privileges and raw-table grants, and confirms the Houston projection.

11/11 local tests passed, including denial of raw table reads/writes and schema creation, rejection of inadvertently over-granted readiness, no automatic baseline, tampered ledger rejection, migration rollback and unsafe runtime connection rejection. TypeScript and optimized application build passed. The automated tests use synthetic data and PGlite, not cloud credentials. Hosted execution and CI evidence appear below. Cloud application readiness remains unverified. No authentication or user data implemented yet.

## Hosted access validation — 2026-12-26

- Applied migration 0002 (SHA-256: `ae040ff94c6837947b767c4ca0b8565d6ba790c58f40698b95ae654f97915e0e`) and recorded the independently verified empty-development baseline (0001) in the migration ledger within a single transaction and under the advisory lock. Both ledger entries and the original 18 HKC base tables were verified. No real event or source records were imported.
- Verified the NOLOGIN catalog reader and worker groups: reader can select the public community projection, cannot select raw events or the migration ledger, and the worker has no schema/data access. The projection returns exactly one community. Created the dedicated `hkc_catalog_login` with no elevated flags or Neon owner-role membership and only the catalog reader membership. Its password was reset in Neon and not committed to the repository.
- Saved exactly two sensitive Preview-only environment variables, `HKC_CATALOG_DATABASE_URL` (pooled, restricted catalog login) and `HKC_CATALOG_EXPECTED_HOST`. Detached only the development project's automatic Neon integration connection, removing the 23 integration-generated variables and retaining the database on the existing Free plan. Both scoped environment variables were verified by name, target and sensitivity without decrypting stored values. At that point no database-dependent website had been deployed.
- GitHub Actions foundation CI completed successfully for feature commit `6f59c2f90d11c2e797230e53ee20eaaa0b357af5`. Local liveness returned HTTP 200; unconfigured local readiness safely returned HTTP 503.
- Vercel reports all deployments protected by Vercel Authentication. Its first-deployment behavior assigns a new project's first deployment to the Production environment, including when Preview is requested; it would not receive the Preview-only credentials. The initial checkpoint awaited explicit approval for the isolated development-project bootstrap. Chip subsequently approved it without assigning any public custom domain. No production HKC release, domain or change to the legacy calendar was initiated.
- Remaining gates: establish controlled migration credentials and a migration/recovery runbook; design scoped write access, accounts, authorization and worker synchronization. The worker group has intentionally not been granted writes. No production data, authentication, or public release is ready.

## Protected deployment verification — 2026-12-26

- After Chip approved the isolated development project's first deployment, deployed the reviewed web-only source snapshot (no legacy collector or credential files) using source-file uploads. The first deployment uses the project's Vercel Production environment as a bootstrap, not HKC public production. The following deployment uses Preview with its two scoped variables. Vercel Authentication remains enabled for all deployments; no custom domain or production database connection was configured. The repository is not yet Git-linked for Vercel automatic deployments.
- Bootstrap built successfully, liveness HTTP 200 and readiness HTTP 503 (no database credentials in that environment). Preview built successfully; liveness HTTP 200, readiness HTTP 200 with `{"status":"ready"}`, and `Cache-Control: no-store`. This verifies actual Neon authentication and the runtime permission checks through the deployed Next.js application.
- Preview landing page returned HTTP 200, linked to the existing calendar, and included noindex. `robots.txt` disallowed indexing. No source/event imports or new public functionality were released. The readiness check is not a full integration, security, recurrence, or collector acceptance test.
- During verification, identified that the liveness payload used the old "not-configured" marker even when database readiness passed. Updated it to "not-checked" and added a regression test to distinguish liveness from readiness.

- After the liveness correction, all 12 local tests, TypeScript checks and the optimized Next.js build passed. The corrected protected Preview returned HTTP 200 for both liveness (database not-checked) and readiness; CI passed for that revision.

## Working calendar slice — 2026-12-26

Coverage: R2-01, R2-03/04/06/08/10/13/14/15 and R5-01/02/03/04 (quick view only), R5-17 (dark-first), R5-18 (partial). These are development evidence, not full acceptance.

- Migration 0003 (`8c1941b7273b55c6ee3bef14303ecb898f9e88ebdb4b018417b7a23818a91725`) created the security-barrier public event projection. Ran the reviewed migration body and ledger insert atomically after verifying the previous two exact digests and an empty development catalog. No raw table permissions were granted.
- Inserted the separate, non-migration fictional demo fixture. A first manual paste with an extra draft column was rejected atomically; the corrected fixture succeeded. Verified five stored events, four published projection rows, zero collection sources, zero draft leakage; catalog login can select the view but cannot select raw events or update the view.
- 17/17 local tests passed, including spring DST wall-clock recurrence, RDATE/EXDATE, occurrence cancellation and rescheduling, date-only multi-day overlap, range validation, draft exclusion and read-only access. TypeScript and optimized Next.js build passed after resolving the RRule package's ESM/CJS interoperability.
- The calendar UI provides week, day, month, 30-day upcoming list; search, organization (including co-host), category, interest, venue and date filters; a keyboard-dismissable detail dialog; current-time scroll; Central time and clear synthetic fixture notice. The data endpoint returns bounded ranges from Neon, not raw event records.
- Scope limitations: common DAILY/WEEKLY/MONTHLY/YEARLY recurrence rules with IANA zones only; high-frequency rules or malformed recurrence values are flagged for review. This does not implement full ICS import/export, arbitrary VTIMEZONE definitions, recurrence series changes, publication workflow, persistent event pages, organization directory, subscriptions, accounts or Mac collector synchronization. No public launch or actual public events yet.
