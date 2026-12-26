# Repository and collector baseline

Development starts from 3af3060cfbfa2e7c519744cf59e6d8b7c6ff40ad. The legacy production site, source configuration and master feed are published from docs/. Keep the exact existing master subscription URL working; do not restructure those assets or enable branch protection until the compatibility publisher is isolated.

The current collector is Python + Playwright + native iCalendar exports on a local macOS worker. The existing LaunchAgent schedules four executions daily, six hours apart. The approved target is every four hours with configurable source overrides. Preserve the working authorized discovery method; use source-specific outcome and completeness validation before reconciliation. Implement safe credential storage, sanitized logging, bounded retries and atomic publication.

A detailed private review of the local source archive and historical data is retained in the project file library. It is intentionally not published in this public repository. No local credential/session material, raw diagnostic files, historical archives or production user data are tracked here. Historical imports will be validated for provenance, public visibility, UID/recurrence identity, and source completeness before production use.

No production settings or live data were changed during the audit. Code changes are developed separately and verified before explicit release approval.
