# HKC 2.0 — Approved Requirements Register

Baseline: December 26, 2026. Source: Chip's seven completed questionnaires. All 115 selections are approved product requirements, not implemented features. IDs are stable; milestones refer to IMPLEMENTATION_PLAN.md. Tests in TESTING.md must establish evidence before launch. Recommendations elsewhere do not silently change this baseline.

## R1 — Core product and infrastructure (12)

| ID | Approved requirement | Milestone |
|---|---|---|
| R1-01 | Houston first; architect for geographic expansion. | M2 |
| R1-02 | Refresh branding and visual identity. | M5 |
| R1-03 | Existing repository with development branch. | M1 |
| R1-04 | Public calendar, no login required. | M5 |
| R1-05 | Optional accounts and anonymous subscriptions. | M6 |
| R1-06 | Organization and event category subscription filtering. | M6 |
| R1-07 | Admin, organization and moderated public submissions. | M7 |
| R1-08 | Organization ownership with administrator verification. | M7 |
| R1-09 | Trusted sources auto-publish; other submissions require approval. | M4 |
| R1-10 | Retain events indefinitely; hide historical events from default views. | M2 |
| R1-11 | Default collection every four hours. | M3 |
| R1-12 | Email and dashboard operational notifications. | M3 |

## R2 — Event data and classification (15)

| ID | Approved requirement | Milestone |
|---|---|---|
| R2-01 | Primary host plus co-hosts. | M2 |
| R2-02 | Configurable organization types. | M2 |
| R2-03 | Multiple event categories. | M2 |
| R2-04 | Separate configurable community interest tags. | M2 |
| R2-05 | Rules-based classification initially; optional AI assistance later. | M3 |
| R2-06 | Centralized reusable venue records. | M2 |
| R2-07 | Authorized external images and direct uploads. | M5 |
| R2-08 | Recurring series with individual occurrence exceptions. | M2 |
| R2-09 | Automatically merge high-confidence matches; review uncertain matches. | M3 |
| R2-10 | Mark cancelled, retain history and update subscriptions. | M3 |
| R2-11 | Field-level administrative overrides survive future collections. | M3 |
| R2-12 | Parent events with optional child events. | M2 |
| R2-13 | Free, paid, donation, members-only, unknown admission; optional price and registration URL. | M2 |
| R2-14 | Public events only; allow unpublished drafts and moderation records. | M2 |
| R2-15 | Show original event link and verified status where applicable. | M5 |

## R3 — Collection operations (16)

| ID | Approved requirement | Milestone |
|---|---|---|
| R3-01 | Default four-hour interval with per-source overrides. | M3 |
| R3-02 | Run all sources, individual sources or retry failed sources remotely. | M3 |
| R3-03 | Source configuration in Neon, managed via admin portal. | M4 |
| R3-04 | Sequential Facebook collection; limited parallel ICS downloads. | M3 |
| R3-05 | Up to three attempts with exponential backoff. | M3 |
| R3-06 | Pause Facebook collection on auth failure, continue ICS sources, alert immediately. | M3 |
| R3-07 | Dedicated manual reauthentication utility on Mac Mini. | M3 |
| R3-08 | Automatically cancel after three successful collections in which an event is missing. | M3 |
| R3-09 | Quarantine suspicious empty results, retain existing data, alert. | M3 |
| R3-10 | Retain validated results locally during Neon outages and retry sync. | M3 |
| R3-11 | Keep sanitized source payloads 90 days. | M3 |
| R3-12 | Detailed local logs, sanitized cloud logs and run summaries. | M3 |
| R3-13 | Monitor scheduled collection results only (no heartbeat). | M3 |
| R3-14 | Controlled deployment script with version tracking and rollback. | M3 |
| R3-15 | Test collection and preview results before source activation. | M4 |
| R3-16 | Execution limits, browser cleanup and configurable concurrency. | M3 |

## R4 — Administration and permissions (16)

| ID | Approved requirement | Milestone |
|---|---|---|
| R4-01 | Email/password only authentication. | M2 |
| R4-02 | Role-based permissions with community and organization scopes. | M2 |
| R4-03 | Optional MFA for everyone. | M2 |
| R4-04 | Open registration with email verification. | M2 |
| R4-05 | Claims with supporting evidence and administrator review. | M7 |
| R4-06 | Verified organization administrators invite/remove editors and administrators. | M7 |
| R4-07 | Verified organization events publish immediately, subject to moderation and reporting. | M7 |
| R4-08 | Organization source changes require HKC administrator approval. | M7 |
| R4-09 | Individual field edits preserve source values and support removing overrides. | M4 |
| R4-10 | Bulk classification, publishing, cancellation and organization assignment. | M4 |
| R4-11 | Centralized moderation queue with assignment, notes and decision history. | M4 |
| R4-12 | Audit all material data, configuration and permission changes with before/after values. | M4 |
| R4-13 | Archive by default; restricted permanent deletion for privacy/legal requirements. | M4 |
| R4-14 | Aggregate subscription statistics only; restricted support tools when necessary. | M6 |
| R4-15 | Platform branding, contact, categories, interests and operational settings editable in admin. | M4 |
| R4-16 | Organizations receive aggregate event views and subscription counts; no individual identities. | M7 |

## R5 — Public experience and subscriptions (20)

| ID | Approved requirement | Milestone |
|---|---|---|
| R5-01 | Week view default on desktop and mobile; alternative views available. | M5 |
| R5-02 | Month, week, day and upcoming event list views. | M5 |
| R5-03 | Browse filters for organization, category, community interest, venue and date. | M5 |
| R5-04 | Event quick-view modal and permanent shareable event page. | M5 |
| R5-05 | Match any selected organization AND any selected category. | M6 |
| R5-06 | Dynamic all organizations or fixed selected organizations. | M6 |
| R5-07 | Optional community-interest subscription filter. | M6 |
| R5-08 | Multiple independently configurable calendars per registered account. | M6 |
| R5-09 | Optional email recovery or account linking for anonymous subscriptions. | M6 |
| R5-10 | Customizable calendar display names with neutral default. | M6 |
| R5-11 | ICS subscription URL, webcal link, downloadable ICS and individual event export. | M6 |
| R5-12 | Searchable organization directory, profiles, filters and dedicated feeds. | M5 |
| R5-13 | Public venue pages with location, accessibility and upcoming events. | M5 |
| R5-14 | Shareable URLs and social preview metadata. | M5 |
| R5-15 | Anyone can submit events with email verification and spam protection. | M7 |
| R5-16 | Public event reporting with spam protection. | M7 |
| R5-17 | Dark-first, modern bold community aesthetic; optional light mode. | M5 |
| R5-18 | WCAG 2.2 AA, responsive layouts, keyboard accessibility. | M8 |
| R5-19 | Index public events, organizations and venues; exclude accounts and private feeds. | M5 |
| R5-20 | Installable progressive web app. | M5 |

## R6 — Security, privacy and governance (18)

| ID | Approved requirement | Milestone |
|---|---|---|
| R6-01 | Privacy-focused aggregate analytics without advertising trackers. | M8 |
| R6-02 | Essential and functional cookies only. | M8 |
| R6-03 | Email required, display name optional. | M2 |
| R6-04 | No public individual profiles. | M2 |
| R6-05 | Never share individual subscription preferences; aggregate only. | M6 |
| R6-06 | Separate feed and management tokens, revocation and rotation. | M6 |
| R6-07 | Self-service account deletion, remove personal data, anonymize required history. | M8 |
| R6-08 | Anonymous subscriptions persist until deleted or revoked. | M6 |
| R6-09 | Retain administrative audit indefinitely; redact PII as needed. | M8 |
| R6-10 | Delete claim evidence 90 days after resolution; retain decision history. | M7 |
| R6-11 | Collect public event information only, not attendees, profiles, comments or reactions. | M3 |
| R6-12 | Non-explicit promotional images, moderate reported content. | M7 |
| R6-13 | Organizer event-specific age restrictions; no visitor birthdates. | M5 |
| R6-14 | Publish privacy policy, terms, listing standards and reporting policy. | M8 |
| R6-15 | Dedicated correction/removal workflow with documented resolution. | M7 |
| R6-16 | Transactional emails default, optional community announcements. | M8 |
| R6-17 | Neon recovery plus encrypted independent scheduled backups. | M8 |
| R6-18 | Immediate administrator and appropriate affected-user security incident notifications. | M8 |

## R7 — Deployment and migration (18)

| ID | Approved requirement | Milestone |
|---|---|---|
| R7-01 | Single public launch with all approved functionality. | M10 |
| R7-02 | Local development, Vercel previews, isolated production resources. | M1 |
| R7-03 | Protected main, development and feature branches. | M1 |
| R7-04 | Explicit production approval through PR merge to main. | M10 |
| R7-05 | Preserve exact existing master feed URL through compatibility endpoint or bridge. | M9 |
| R7-06 | Import all available valid historical and upcoming events. | M9 |
| R7-07 | At least seven days of parallel operation with successful reconciliation checks. | M9 |
| R7-08 | Rollback to previous public application and legacy publishing process. | M9 |
| R7-09 | Target under $10/month recurring costs excluding hardware/internet. | M1 |
| R7-10 | Validate proposed provider costs, capabilities and acceptable-use terms before use. | M1 |
| R7-11 | Acquire new dedicated HKC domain. | M10 |
| R7-12 | Native Python venv and macOS launchd service. | M3 |
| R7-13 | Unit, integration, calendar-feed regression and critical browser tests. | M8 |
| R7-14 | Versioned migrations with explicit production execution and recovery procedures. | M2 |
| R7-15 | Independent daily encrypted backups, 30-day daily and one-year monthly retention. | M8 |
| R7-16 | Architecture, setup, deployment, operations, data model, decisions and troubleshooting docs. | M1 |
| R7-17 | Public announcement, migration FAQ and listed-organization outreach. | M10 |
| R7-18 | Prioritized GitHub backlog, milestones and acceptance criteria. | M1 |

## Confirmed complementary decisions

- Vercel public application + Neon PostgreSQL; Mac Mini running the existing Python/Playwright collector; no Meta API or marketing partnership.
- FullCalendar; preserve current responsive behavior, text unescaping, host metadata, organization linktree, calendar scrolling and the established event download.
- Develop privately/in preview while existing HKC runs. No public incremental releases.
- Proposed safeguards for R3-08: count only authoritative complete, validated snapshots where the event falls in the source's advertised coverage; no increments for timeouts, partial/empty quarantine, missing auth, or disabled source. Other authoritative sources and manual overrides protect active events. Reappearing events may reinstate automatically unless a manual status override applies.
- Five remaining architectural choices must not be mistaken for approvals: specific authentication library, email provider, image storage, backup destination, and exact domain. See DECISIONS.md.
