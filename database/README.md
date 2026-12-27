# Database migrations — development only

Run reviewed versioned SQL migrations against a disposable PostgreSQL/Neon development database. This initial migration is intentionally limited to geographic scope, organization and source catalog, canonical events, time representations, recurrence exceptions, taxonomies and source provenance; it seeds Houston but no live sources. Auth/roles/grants, full event lifecycle enforcement, job queue, reconciliation/classification, moderation, subscription tokens, analytics, audit and privacy retention are later M2/M3/M4/M6 work.

The schema uses same-community composite foreign keys and explicit defaults (source disabled, event draft). Application security, SSRF validation, event parent cycle checks, primary/cohost uniqueness, publication validation, stable revision logic, complete source outcome rules, and actual scoped grants still need implementation. Do not treat structural constraints as a complete authorization solution.

`web/npm run test` applies the migration to a disposable PostgreSQL-compatible PGlite database. In a separately authorized Neon development environment, use a direct migration connection with an appropriately scoped migration role and stop on any SQL error. Do not run against production before review, preflight recovery, complete tests and explicit approval.

## Migration runner (development only)

Run these commands from `web/` after configuring **local operator-only** environment variables from `.env.example`. Never deploy the migration connection, never put it in Git, and never use it as a web/worker runtime connection.

```sh
npm run db:migrate -- status
npm run db:migrate -- apply
```

The runner accepts a direct PostgreSQL connection only, requires an explicit development environment, expected host/database and matching operator target confirmation, uses a session advisory lock, verifies ordered SHA-256 checksums, and commits each migration with its ledger row in a single transaction. Any malformed, divergent, or untracked history stops execution. The runtime role cannot read/manage the ledger. Do not edit an already-applied migration; add the next numbered migration instead.

The initial hosted Neon database was created manually before the runner existed. Only after independently verifying the original migration and table/seed state, set `HKC_BASELINE_0001_SHA256` to the documented checksum and run `npm run db:migrate -- baseline-0001` once. A shape check alone does not prove identical DDL. Subsequent migrations run normally; a reviewed manual execution may record a `reviewed_manual` ledger entry in the same transaction as the exact migration body. Do not run baseline on a different database or after real imports. No production execution path is enabled.

## Database role boundaries

Migration 0002 adds NOLOGIN roles `hkc_catalog_reader` and `hkc_worker`. The reader may select explicitly public projections only (communities in 0002, published calendar entries in 0003 and active organization profiles in 0004), not raw canonical events, source data, link tables, ledger or schema writes. The worker has no grants until its reconciliation contract is reviewed. Provision the distinct `hkc_catalog_login` role via SQL (no password in version control), grant only the catalog-reader role, verify no elevated role memberships, and set/reset the password through the Neon management interface rather than storing it in SQL history. Store only the pooled restricted-role connection in the protected preview environment under `HKC_CATALOG_DATABASE_URL`, along with the expected pooled host. Use a separate privileged, direct migration connection restricted to the development operator. Never fall back to Marketplace owner credentials. Before any deployment, remove or isolate unnecessary integrated owner and addon credentials; do not expose privileged database credentials to runtime code.
