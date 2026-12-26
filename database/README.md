# Database migrations — development only

Run reviewed versioned SQL migrations against a disposable PostgreSQL/Neon development database. This initial migration is intentionally limited to geographic scope, organization and source catalog, canonical events, time representations, recurrence exceptions, taxonomies and source provenance; it seeds Houston but no live sources. Auth/roles/grants, full event lifecycle enforcement, job queue, reconciliation/classification, moderation, subscription tokens, analytics, audit and privacy retention are later M2/M3/M4/M6 work.

The schema uses same-community composite foreign keys and explicit defaults (source disabled, event draft). Application security, SSRF validation, event parent cycle checks, primary/cohost uniqueness, publication validation, stable revision logic, complete source outcome rules, and actual scoped grants still need implementation. Do not treat structural constraints as a complete authorization solution.

`web/npm run test` applies the migration to a disposable PostgreSQL-compatible PGlite database. In a separately authorized Neon development environment, use a direct migration connection with an appropriately scoped migration role and stop on any SQL error. Do not run against production before review, preflight recovery, complete tests and explicit approval.
