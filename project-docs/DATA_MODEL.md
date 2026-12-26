# Canonical data model — design draft (not executable migrations)

Scope IDs are required on geographic entities; unique slugs per community. UUID internal keys, UTC timestamps for audit/instants, immutable external calendar UID, explicit source/local/tz fields. Restrictive foreign keys and transactions; no unscoped query implied by membership. Prefer archival flags for public entities and content versions. Never store auth cookies in Neon.

| Entities | Fields / invariants |
|---|---|
| communities | id, slug, name, timezone, status. Seed Houston / America/Chicago. |
| organizations, organization_types, organization_links | community_id, slug, display name, description, logo asset, color, type, verified_at, archive status; links ordered and validated. |
| organization_roles, organization_claims, claim_evidence | scoped role assignments; claims with evidence asset, status, submitted/reviewed timestamps, decision; evidence deleted 90 days after resolution. Prevent removal of last viable admin without transfer. |
| venues | community, slug, name, address, city, web, accessibility details, visibility; allow virtual and unknown. |
| categories, interests | independently configurable public taxonomies, community-scoped, slug, active status; explicit uncategorized fallback. |
| events | community, stable public ID/slug/ICS UID, primary host, parent_event_id optional same community (no cycles), name, summary/description, location/venue, original URL, age restriction, admission type/optional amount-currency/registration URL, publication and cancellation states, provenance, created/updated/sequence. |
| event_cohosts, event_categories, event_interests | unique relationship pairs; same community, no redundant primary co-host; multiple categories and interests. |
| event_schedules | one-off or series with original DTSTART/TZID/date-only flag, exclusive end or duration, recurrence rule, RDATE and EXDATE normalized sets, validated spec/raw preserved, timezone definitions as needed; canonical event ID unique. |
| event_occurrence_exceptions | canonical event ID, stable recurrence identity in original series timezone or date-only domain, replacement dates/status/field values. Unique(event, recurrence identity); moved occurrence must suppress original. |
| occurrence projections (optional) | limited indexed look-ahead window for UI, derived and refreshable, not source of truth; never expand unbounded rules. |
| sources | community, organization, source type (FB page/FB single/ICS/direct), authorized URL, interval, enabled/status, authority, coverage semantics, last successful run and next due, validated configuration. No credentials. |
| source_events | source_id, external stable key, external UID & recurrence ID, normalized data, original publication metadata, payload ref, last complete snapshot seen, consecutive qualified absences, state; unique source/key. |
| event_source_links | canonical event to one or more source records, provenance/confidence, merge decisions. Stable mapping; imported UID aliases reserved to prevent duplicate creation. |
| event_overrides | event/field/(optional occurrence), typed override, editor, timestamp, current source value preserved separately, cleared_at. Resolution order override > verified first-party > authoritative structured feed > FB > inference; conflicts reviewed. |
| classification_rules | community, scope, field/keyword predicate, target category/interest, deterministic priority, rule version, enabled. Manual overrides survive. |
| media_assets | owner scope, public/private status, validated MIME/dimensions, storage key, attribution/rights, review state, retention date. |
| users / auth accounts / sessions / verification / MFA | library-managed schema, canonical user_id, normalized email, optional display name, access security; no public user profiles. Password hash only; verified email required. |
| role_assignments | user, role, community/organization scope; uniqueness, enforce hierarchy and least privilege. |
| subscriptions | community, optional owner user, optional verified recovery email, name, enabled, dynamic org/category modes, tags mode, created/updated and revision. No public identity; anonymous never autoexpires. Digest of random high-entropy tokens, separate purpose and rotation metadata; plaintext issued once. |
| subscription_organizations/categories/interests | fixed selected IDs; dynamic all represented explicitly; enforce same community. OR within, AND across dimensions, including eligible co-hosts; no individual preference reporting. |
| collection_jobs | allowed type, source IDs or all scope, status, requested_by, idempotency key, lease expiry, next retry, version, timestamps; restricted worker can claim with transaction; no command strings. |
| collection_runs / source_runs | job, snapshot ID, start/end, outcome, source, counts, completeness/coverage, retry summary, redacted diagnostic code and version. Scheduled-only health derived from expected runs. |
| sanitized_payloads / operational_logs | safe payload with expiry (90 days), structured metadata and sanitized logs with configurable retention; separate local diagnostics. |
| moderation_cases | type (submission, report, duplicate, claim, source change, removal), state, assigned moderator, referenced record, safe notes and decision timeline; unapproved drafts excluded from public API/feed. |
| audit_events | actor or anonymized reference, timestamp, action, entity, diff with redacted tokens/PII, reason, immutable append-only access. |
| notifications / email_outbox | neutral, verified recipients, template/type, idempotency key, retry/status and preference, no sensitive payload. |
| analytics_daily | aggregate counts per community/org/event and date; no individual identities, suppression for small groups, define counting methodology. |
| platform_settings | community/global scope, typed values, changed-by, audit; secrets excluded. |

## Important reconciliation requirements
- Identity: use external source keys including recurrence-ID; preserve imported UID if it identifies the same canonical event; store alias/provenance; resolve collisions via review. One canonical UID per series, stable through rescheduling. Canonical revision increases only when effective content changes (DTSTAMP/SEQUENCE), not each collection.
- Public state derives from source truth, verification/moderation, manual field overrides, authoritative coverage and cancellation. Explicit cancellation may change state independently of absence. Three consecutive successful complete in-scope snapshots with absence trigger automatic cancellation only if no other authoritative evidence still confirms it. A reappearance can restore it unless overridden. Preserve history and original UID.
- Idempotency: unique(source, external key), unique(snapshot, source), and processed records. A retry of same snapshot cannot increment missing counter. Quarantined, partial, expired-auth, or out-of-window source result never increments it.
- Transactionally record source snapshot, observation, effective deltas, audit, and publication revision. Keep last known good data on error.
- Do not infer cancelled events from recurrence series automatically being outside a rolling discovery window. Occurrence exceptions may have different status; cancelled series and exceptions must be represented correctly.
- DB deletion: archive events by default; restricted permanent deletion removes user data, private files, and applicable derivatives, with redacted lawful audit and backup expiry/replay deletion procedure.
- Migration sequencing: design constraints and data contracts, apply development migrations, validate fixtures and migration reversibility, then explicit production execution with preflight recovery point.
