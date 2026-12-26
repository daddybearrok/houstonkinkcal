# Houston Kink Calendar (HKC) 2.0

Community event discovery and syndication: a public calendar, searchable directory, verified organization publishing, personalized calendar subscriptions, and private operations portal.

**Status: development foundation; not deployed.** The existing GitHub Pages calendar remains production. This directory documents the approved requirements and proposed implementation for the development branch.

## Where to start
- [Requirements](REQUIREMENTS.md): 115 approved choices.
- [Repository audit](REPOSITORY_AUDIT.md): pinned evidence, risks, missing local source.
- [Architecture](ARCHITECTURE.md) and [Data model](DATA_MODEL.md): proposed technical foundation.
- [Implementation plan](IMPLEMENTATION_PLAN.md): deliverables, backlog and acceptance criteria.
- [Migration plan](MIGRATION_PLAN.md), [Operations](OPERATIONS.md), [Testing](TESTING.md), [Security](SECURITY.md), [Budget](BUDGET.md), [Decisions](DECISIONS.md).

## Environment and workflow
Target: native Python + Playwright on the always-on Mac Mini, Vercel for the Next.js public and administrative application, Neon PostgreSQL for canonical data. Use a private local working directory for runtime state; repository is public. No credentials or private user data in Git.

Development setup instructions will be finalized once the actual Mac Mini collector and dependencies are supplied. Start by auditing the local files with secrets removed; do not run collector or publishing scripts from this package. Obtain approval before creating branches, committing, configuring services, applying migrations, changing Pages, registering a domain, or deploying.

The current master URL remains https://daddybearrok.github.io/houstonkinkcal/houston-kink-cal.ics through migration and launch.
