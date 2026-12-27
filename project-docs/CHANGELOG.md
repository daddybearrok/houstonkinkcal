# Changelog

## 2.0 — Unreleased
- 115 product requirements approved (seven rounds).
- Initial repository and local collector review completed.
- Development foundation documentation isolated from legacy Pages assets.
- No production deployment, provisioning, or release.
- Development branch created from the unchanged legacy baseline.
- Added a non-indexable Next.js preview and first catalog migration on an isolated feature branch.
- Six disposable PostgreSQL-compatible catalog tests passed; TypeScript, optimized build and local HTTP smoke checks passed. Neon, deployment, authorization and full calendar regression tests remain pending.
- Added explicit development migration runner, checksum ledger and restricted initial public-catalog role.
- Added fail-closed read-only readiness endpoint and expanded local schema and role tests.

- Deployed protected development and preview environments, verified Neon readiness, then added a read-only published-event projection and working calendar slice with fictional fixtures. Public cutover and real event imports remain pending.
- Restored the organization linktree feature and host/co-host interactions, directory cards, safe legacy profile preparation, subscription navigation and scroll behavior in the development calendar.
- Approved development-only import of legacy public profiles and 946 calendar snapshots: 133 event/series records, six occurrence exceptions, six profiles and nine links; six archive-only future listings held pending. Existing public feed and collector untouched.
