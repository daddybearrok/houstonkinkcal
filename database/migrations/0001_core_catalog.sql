-- HKC 2.0 M2 foundation (development only).
-- A deliberately limited catalog/identity migration; auth, permissions, worker
-- reconciliation, subscriptions and media are subsequent reviewed migrations.
BEGIN;
CREATE SCHEMA hkc;
REVOKE ALL ON SCHEMA hkc FROM PUBLIC;

CREATE TABLE hkc.communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  timezone text NOT NULL CHECK (length(trim(timezone)) > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hkc.organization_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  archived_at timestamptz,
  UNIQUE (community_id, slug),
  UNIQUE (community_id, id)
);

CREATE TABLE hkc.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  type_id uuid,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  color text CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  verified_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, slug),
  UNIQUE (community_id, id),
  FOREIGN KEY (community_id, type_id) REFERENCES hkc.organization_types(community_id, id)
);

CREATE TABLE hkc.organization_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  label text NOT NULL CHECK (length(trim(label)) > 0),
  url text NOT NULL CHECK (url ~ '^https?://'),
  sort_order integer NOT NULL DEFAULT 0,
  FOREIGN KEY (community_id, organization_id) REFERENCES hkc.organizations(community_id, id)
);

CREATE TABLE hkc.venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  address text,
  website text CHECK (website IS NULL OR website ~ '^https?://'),
  accessibility_info text,
  kind text NOT NULL DEFAULT 'physical' CHECK (kind IN ('physical','virtual','unknown')),
  archived_at timestamptz,
  UNIQUE (community_id, slug),
  UNIQUE (community_id, id)
);

CREATE TABLE hkc.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  archived_at timestamptz,
  UNIQUE (community_id, slug),
  UNIQUE (community_id, id)
);

CREATE TABLE hkc.interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  archived_at timestamptz,
  UNIQUE (community_id, slug),
  UNIQUE (community_id, id)
);

CREATE TABLE hkc.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  organization_id uuid NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  source_kind text NOT NULL CHECK (source_kind IN ('facebook_events','fb_single_event','ics','direct')),
  source_url text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  enabled boolean NOT NULL DEFAULT false,
  authorized_at timestamptz,
  interval_minutes integer NOT NULL DEFAULT 240 CHECK (interval_minutes BETWEEN 15 AND 10080),
  coverage_kind text NOT NULL DEFAULT 'unknown' CHECK (coverage_kind IN ('unknown','complete','windowed','single_event')),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (community_id, id),
  FOREIGN KEY (community_id, organization_id) REFERENCES hkc.organizations(community_id, id),
  CHECK (source_kind = 'direct' OR source_url IS NOT NULL),
  -- Source URL validation (including SSRF protection) and approval require application-level checks.
  CHECK (NOT enabled OR (authorized_at IS NOT NULL AND archived_at IS NULL))
);

CREATE TABLE hkc.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES hkc.communities(id),
  primary_host_id uuid NOT NULL,
  parent_event_id uuid,
  venue_id uuid,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ical_uid text NOT NULL CHECK (length(trim(ical_uid)) > 0),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text NOT NULL DEFAULT '',
  location_text text,
  original_url text CHECK (original_url IS NULL OR original_url ~ '^https?://'),
  age_restriction text,
  admission_kind text NOT NULL DEFAULT 'unknown' CHECK (admission_kind IN ('free','paid','donation','members_only','unknown')),
  admission_price numeric(12,2) CHECK (admission_price IS NULL OR admission_price >= 0),
  admission_currency text CHECK (admission_currency IS NULL OR admission_currency ~ '^[A-Z]{3}$'),
  registration_url text CHECK (registration_url IS NULL OR registration_url ~ '^https?://'),
  publication_state text NOT NULL DEFAULT 'draft' CHECK (publication_state IN ('draft','pending','published','archived')),
  event_status text NOT NULL DEFAULT 'confirmed' CHECK (event_status IN ('confirmed','tentative','cancelled')),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  revision_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, id),
  UNIQUE (community_id, slug),
  UNIQUE (community_id, ical_uid),
  FOREIGN KEY (community_id, primary_host_id) REFERENCES hkc.organizations(community_id, id),
  FOREIGN KEY (community_id, venue_id) REFERENCES hkc.venues(community_id, id),
  FOREIGN KEY (community_id, parent_event_id) REFERENCES hkc.events(community_id, id),
  CHECK (parent_event_id IS NULL OR parent_event_id <> id),
  CHECK ((admission_price IS NULL) = (admission_currency IS NULL))
);
COMMENT ON COLUMN hkc.events.ical_uid IS 'Preserve validated legacy calendar UIDs. Use immutable canonical identities; review collisions.';

CREATE TABLE hkc.event_cohosts (
  community_id uuid NOT NULL,
  event_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  PRIMARY KEY (event_id, organization_id),
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id) ON DELETE CASCADE,
  FOREIGN KEY (community_id, organization_id) REFERENCES hkc.organizations(community_id, id)
);
CREATE TABLE hkc.event_categories (
  community_id uuid NOT NULL,
  event_id uuid NOT NULL,
  category_id uuid NOT NULL,
  PRIMARY KEY (event_id, category_id),
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id) ON DELETE CASCADE,
  FOREIGN KEY (community_id, category_id) REFERENCES hkc.categories(community_id, id)
);
CREATE TABLE hkc.event_interests (
  community_id uuid NOT NULL,
  event_id uuid NOT NULL,
  interest_id uuid NOT NULL,
  PRIMARY KEY (event_id, interest_id),
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id) ON DELETE CASCADE,
  FOREIGN KEY (community_id, interest_id) REFERENCES hkc.interests(community_id, id)
);

CREATE TABLE hkc.event_schedules (
  event_id uuid PRIMARY KEY,
  community_id uuid NOT NULL,
  time_basis text NOT NULL CHECK (time_basis IN ('date','utc','tzid','floating')),
  start_date date,
  end_date date,
  start_instant timestamptz,
  end_instant timestamptz,
  local_start timestamp without time zone,
  local_end timestamp without time zone,
  timezone_id text,
  -- Raw, normalized recurrence fields retain original timezone and value type.
  rrule text,
  rdates jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rdates) = 'array'),
  exdates jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(exdates) = 'array'),
  timezone_definition text,
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id) ON DELETE CASCADE,
  CHECK (
    (time_basis = 'date' AND start_date IS NOT NULL AND end_date IS NOT NULL AND end_date > start_date
      AND start_instant IS NULL AND end_instant IS NULL
      AND local_start IS NULL AND local_end IS NULL AND timezone_id IS NULL)
    OR
    (time_basis <> 'date' AND start_date IS NULL AND end_date IS NULL
      AND start_instant IS NOT NULL AND end_instant >= start_instant
      AND end_instant IS NOT NULL
      AND ((time_basis = 'utc' AND timezone_id IS NULL AND local_start IS NULL AND local_end IS NULL)
        OR (time_basis IN ('tzid','floating') AND local_start IS NOT NULL
          AND local_end IS NOT NULL AND timezone_id IS NOT NULL
          AND length(trim(timezone_id)) > 0)))
  )
);
COMMENT ON COLUMN hkc.event_schedules.end_date IS 'All-day end is exclusive; preserve date-only semantics.';
COMMENT ON COLUMN hkc.event_schedules.timezone_id IS 'TZID or community zone used to resolve floating values; validate against IANA or source VTIMEZONE.';

CREATE TABLE hkc.event_occurrence_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL,
  event_id uuid NOT NULL,
  recurrence_identity text NOT NULL CHECK (length(trim(recurrence_identity)) > 0),
  recurrence_value text NOT NULL,
  recurrence_value_type text NOT NULL CHECK (recurrence_value_type IN ('date','utc','tzid','floating')),
  recurrence_tzid text,
  occurrence_status text NOT NULL DEFAULT 'confirmed' CHECK (occurrence_status IN ('confirmed','tentative','cancelled')),
  replacement_fields jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(replacement_fields) = 'object'),
  UNIQUE (event_id, recurrence_identity),
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id) ON DELETE CASCADE,
  CHECK ((recurrence_value_type = 'tzid') = (recurrence_tzid IS NOT NULL))
);

-- Collection evidence remains separate from canonical events.
CREATE TABLE hkc.source_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL,
  source_id uuid NOT NULL,
  snapshot_key text NOT NULL CHECK (length(trim(snapshot_key)) > 0),
  collected_at timestamptz NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('complete','partial','failed','quarantined')),
  coverage_start timestamptz,
  coverage_end timestamptz,
  record_count integer NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  error_code text,
  UNIQUE (source_id, snapshot_key),
  UNIQUE (community_id, source_id, id),
  FOREIGN KEY (community_id, source_id) REFERENCES hkc.sources(community_id, id),
  CHECK ((coverage_start IS NULL) = (coverage_end IS NULL)),
  CHECK (coverage_end IS NULL OR coverage_end > coverage_start)
);

CREATE TABLE hkc.source_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL,
  source_id uuid NOT NULL,
  -- Stable source key identifies each logical VEVENT, including recurrence exceptions.
  external_key text NOT NULL CHECK (length(trim(external_key)) > 0),
  external_uid text NOT NULL,
  recurrence_identity text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_key),
  UNIQUE (community_id, source_id, id),
  UNIQUE (community_id, id),
  FOREIGN KEY (community_id, source_id) REFERENCES hkc.sources(community_id, id)
);

CREATE TABLE hkc.source_observations (
  community_id uuid NOT NULL,
  source_id uuid NOT NULL,
  snapshot_id uuid NOT NULL,
  source_event_id uuid NOT NULL,
  normalized_data jsonb NOT NULL CHECK (jsonb_typeof(normalized_data) = 'object'),
  PRIMARY KEY (snapshot_id, source_event_id),
  FOREIGN KEY (community_id, source_id, snapshot_id) REFERENCES hkc.source_snapshots(community_id, source_id, id),
  FOREIGN KEY (community_id, source_id, source_event_id) REFERENCES hkc.source_events(community_id, source_id, id)
);
COMMENT ON TABLE hkc.source_observations IS 'Store approved public-event fields only; no raw browser pages, credentials, attendees or comments.';

CREATE TABLE hkc.event_source_links (
  community_id uuid NOT NULL,
  event_id uuid NOT NULL,
  source_event_id uuid NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, source_event_id),
  UNIQUE (source_event_id),
  FOREIGN KEY (community_id, event_id) REFERENCES hkc.events(community_id, id),
  FOREIGN KEY (community_id, source_event_id) REFERENCES hkc.source_events(community_id, id)
);

CREATE INDEX events_public_catalog_idx ON hkc.events(community_id, publication_state, event_status);
CREATE INDEX events_primary_host_idx ON hkc.events(community_id, primary_host_id);
CREATE INDEX events_venue_idx ON hkc.events(community_id, venue_id);
CREATE INDEX events_parent_idx ON hkc.events(community_id, parent_event_id);
CREATE INDEX sources_org_idx ON hkc.sources(community_id, organization_id);
CREATE INDEX snapshots_source_time_idx ON hkc.source_snapshots(source_id, collected_at DESC);
CREATE INDEX schedules_start_idx ON hkc.event_schedules(community_id, start_instant);
CREATE INDEX schedules_date_idx ON hkc.event_schedules(community_id, start_date);
CREATE INDEX cohosts_filter_idx ON hkc.event_cohosts(community_id, organization_id);
CREATE INDEX event_category_filter_idx ON hkc.event_categories(community_id, category_id);
CREATE INDEX event_interest_filter_idx ON hkc.event_interests(community_id, interest_id);
CREATE INDEX source_links_event_idx ON hkc.event_source_links(community_id, event_id);

-- Houston is the only initial geographic community. No live sources activated.
INSERT INTO hkc.communities(slug, name, timezone) VALUES ('houston','Houston','America/Chicago');
COMMIT;
