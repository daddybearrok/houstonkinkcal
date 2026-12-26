# Decision records

Status: Approved = explicit user choice; Proposed = reviewed but unapproved implementation; Open = decision or evidence required. See REQUIREMENTS.md for full product requirements.

| ADR | Decision | Status |
|---|---|---|
| 001 | Keep Mac Mini worker; retain Playwright collection method subject to verification and authorized use; skip Meta API. | Approved |
| 002 | Vercel + Neon, cloud public side decoupled from scraper. | Approved |
| 003 | Houston first, community-scoped extensibility. | Approved |
| 004 | Existing repo, protected main, dev + feature branches; explicit production merge. | Approved; actual main unprotected |
| 005 | Single public launch and 7-day parallel verification. | Approved |
| 006 | Anonymous optional accounts; separate feed/management tokens; non-expiring anonymous subscriptions. | Approved |
| 007 | Email/password only, optional MFA for all; Better Auth candidate. | Product approved; provider proposed |
| 008 | Recurrence and exceptions, field overrides, three successful qualified absences auto-cancel, no heartbeat. | Approved selections; safeguards proposed |
| 009 | New domain, preserve exact GitHub Pages URL. | Approved direction; domain/bridge implementation open |
| 010 | Target <$10/mo, free tiers subject to provider terms/limits. | Approved |
| 011 | Next.js/TypeScript, Drizzle, Psycopg 3, SQLite outbox, FullCalendar, Tailwind/shadcn. | Proposed except confirmed Python/FullCalendar direction |
| 012 | Resend, Vercel Blob, Turnstile, analytics; adapter boundaries. | Conditional; review provider use policies |
| 013 | Separate public and private assets; independent encrypted backups. | Approved privacy/backup requirements; destination open |
| 014 | Mirror canonical master feed as a small static Pages artifact on a separate publication branch or approved workflow; keep GitHub URL and ensure main protection does not break publisher. | Proposed |
| 015 | Existing docs directory doubles as Pages root; place public development documentation in project-docs/ and keep private operational details out of the repository. | Implemented in development; Pages settings unchanged |
| 016 | Organization type/category/interest seeds, rules, tie-break/conflict scoring, exact feed cancellation horizon, and recurrence export semantics. | Proposed; validate against fixtures and admin review |
| 017 | First-party aggregate analytics instead of tracking individual behavior; preserve existing GoatCounter only after privacy/terms review. | Proposed |
| 018 | Unverified local source code and collection completeness cannot be assumed working. Require local audit before M3. | Open |
