# HKC repository development instructions

## Scope and authority
- Follow project-docs/REQUIREMENTS.md (115 approved decisions); consult project-docs/DECISIONS.md for unresolved design choices. Never substitute suggested defaults for approved choices.
- Preserve existing production static pages, feed, source files and subscription URL until explicit cutover approval. Do not move or rename docs/ production assets simply to tidy the repository.
- Work on isolated feature branches off development; no direct commits to main or deployment/paid provisioning without Chip's explicit approval. Use PRs, tests, versioned migrations, and release gates. Public launch is comprehensive, not incremental.
- Repository is public. Do not commit .env, credentials, Playwright storage states/browser profiles, raw payloads, claim evidence, unredacted logs, production dumps, private URLs or personal subscription data.
- Reuse and test proven collector behavior; do not infer missing Python code from the website. Inspect local source before altering collectors. No access-control bypass, prohibited collection, private event data, attendee lists or unnecessary personal data.
- Vercel hosts public/admin web application; Mac Mini runs authorized source collection sequentially for Facebook, with limited parallel ICS. No mandatory MFA, no social login, no heartbeat. Use DB-backed typed jobs, not remote shell.
- Canonical event and source records must be separate. Preserve existing UIDs, recurrence IDs, dates, TZIDs, status, overrides, and source attribution. Never count incomplete, quarantined or auth-failed results as missing; count only complete authoritative snapshots covering event. Cancel after three qualified absences unless protected by another confirming authority or override.
- Honor privacy, accessibility, security, low-cost budget, source-level fault isolation, idempotent job execution and rollback.
- Tests: unit, integration, ICS regression (DST/recurrence/cancellation), critical browser workflows, permission isolation and privacy. Update docs and requirement-linked evidence with every material change.
- Never run production migration, copy real credentials or upload production data into previews. Use synthetic or sanitized fixtures. Report limitations and unverified assumptions openly.
