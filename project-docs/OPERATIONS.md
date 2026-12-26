# Collector operations — design runbook

Mac Mini remains always-on collector and Plex host. No inbound public access. Use native venv and launchd; choose LaunchAgent/Daemon only after confirming actual user-session requirement. This is a runbook skeleton, not commands proven on Chip's Mac.

## Required local inventory
From the project folder on Mac Mini: list tracked/non-secret code paths and supply the collector scripts, publisher, dependency files, any scheduler plist (with secrets removed), current non-secret configuration, representative redacted logs and historical public feed inventory. Confirm Mac model/macOS/Python version, invocation command, scheduler interval, auth/session method, working directory, run duration, resource usage, and current failure behavior. Never transmit session state, profiles, cookies, keychain data, environments, tokens or private event information. No FB credentials or repository tokens as attachments.

## Proposed service layout
- Code: versioned checkout or release directories; controlled update script with version and rollback.
- Runtime: protected user-specific Application Support directory outside repository; local venv, authentication state and SQLite outbox; 0700 directory/0600 files where applicable. Store secrets in Keychain or securely protected environment configuration, not launchd plist.
- Logs: redacted structured local logs, rotating (proposed 30 days), separate diagnostics (proposed 7 days, private), cloud sanitized source-run summaries and operational logs (proposed 90 days); raw sanitized public payload retention approved 90 days. Do not collect unneeded sensitive content in the first place.
- Scheduler: default four-hour source due-time interval with per-source override; poll pending approved typed jobs on a resource-conscious frequency to be tested (not heartbeat); use launchd to keep one worker/control loop or short scheduled invocations. Wake/reboot semantics tested; one browser context at a time, limited parallel ICS (initial cap two, adjustable).
- Resource safeguards: source timeout, job timeout, process lock, lease reclaim, browser cleanup finally, exponential backoff up to three attempts, jitter, no blind retry on auth failure, no overlap with same session. Tune Plex coexistence from measurements.

## Job lifecycle
1. Queue scheduled due-source or authorized manual operations. Claim transactionally with lease, idempotency key and scope; no arbitrary commands.
2. Validate source URLs, entitlement/authorization, session health, source coverage and expected data shape. If Neon is unavailable, run from last safe cached config only if still authorized and valid; store validated observations durably in outbox then retry sync.
3. Process sources independently; failure/partial/quarantined status cannot change existing canonical data negatively. Auth expired: pause FB adapters, continue external ICS, create immediate alert; dedicated user-attended reauth utility on Mac, no bypass. Test new state before resuming.
4. Stage, normalize, parse recurrence, classify, compare source identity and coverage; quarantine suspicious zero results/count drops; reconcile idempotently, save effective changes and revision. Cancel after third qualified in-coverage absence except manual/other confirming authority. Reappearance restores if no override.
5. Update sanitized run logs and source status, email alert when meaningful; local outbox flush with dedupe. Keep stored feed last-known-good.
6. For onboarding, test with no publish/cancellation side effects; show preview, verify approval, then activate.

## Monitoring (NO heartbeat)
Track scheduled collection attempts, success, expected due, overdue, duration; per-source last success, counts, completeness, auth status, errors, version. Do not label online/offline based just on last run. Proposed cloud overdue check (initially if no successful scheduled collection in 12h) with budget-conscious schedule, alert only on transitions and recovery. Three failed source runs alert; auth failure immediately; unexpected empties quarantine alert; single transient timeout logs only. Delivery provider limits/neutral templates pending. Worker polling for jobs is not health monitoring.

## Troubleshooting & update
- FB authentication expired: halt affected source types; log reason, reauth on Mac, test one authorized source and resume. No bypass.
- Empty/partial: investigate baseline, coverage and configured mapping; review preview before accepting new result.
- DB outage: preserve SQLite pending outbox; verify encryption/access and capacity; retry idempotent sync when recovered.
- Jobs stuck: verify lease and lock, reclaim expired leases with idempotent keys, retry approved operation.
- Scheduler overdue: check launchd and local redacted stderr, Mac power/network/session, next due; no heartbeat.
- Deploy: approved release commit, preflight dependency and schema compatibility, stop old worker without losing queue, install/test venv, validate one dry-run, switch release, restore previous release if failure. Commands and plist will be generated/tested after actual Mac code audit.
- Independent encrypted daily backups of database (and non-reconstructible private assets plus manifest), 30-day daily retention; monthly one year. Store off Mac / independently from Neon. Encryption key separate; quarterly restore exercise proposed. Respect deletion/evidence retention with redaction and restored-data cleanup.
