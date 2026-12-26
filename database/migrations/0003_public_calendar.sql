-- Public calendar read contract. No raw source, draft, moderation or user records.
BEGIN;
CREATE VIEW hkc.public_calendar_events WITH (security_barrier = true) AS
SELECT c.slug AS community_slug, c.timezone AS community_timezone,
       e.slug, e.title, e.description, e.event_status,
       e.location_text, e.original_url, e.age_restriction,
       e.admission_kind, e.admission_price::text, e.admission_currency, e.registration_url,
       jsonb_build_object('slug',o.slug,'name',o.name,'color',o.color,'verified',o.verified_at IS NOT NULL) AS host,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('slug',co.slug,'name',co.name) ORDER BY co.name)
                 FROM hkc.event_cohosts ec JOIN hkc.organizations co ON co.id=ec.organization_id
                 WHERE ec.event_id=e.id AND co.archived_at IS NULL),'[]'::jsonb) AS cohosts,
       CASE WHEN v.id IS NOT NULL THEN jsonb_build_object('slug',v.slug,'name',v.name,'address',v.address) END AS venue,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('slug',cat.slug,'name',cat.name) ORDER BY cat.name)
                 FROM hkc.event_categories p JOIN hkc.categories cat ON cat.id=p.category_id
                 WHERE p.event_id=e.id AND cat.archived_at IS NULL),'[]'::jsonb) AS categories,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('slug',i.slug,'name',i.name) ORDER BY i.name)
                 FROM hkc.event_interests p JOIN hkc.interests i ON i.id=p.interest_id
                 WHERE p.event_id=e.id AND i.archived_at IS NULL),'[]'::jsonb) AS interests,
       s.time_basis, s.start_date::text, s.end_date::text,
       to_char(s.start_instant AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS start_instant,
       to_char(s.end_instant AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS end_instant,
       s.local_start::text, s.local_end::text, s.timezone_id, s.rrule, s.rdates, s.exdates,
       COALESCE((SELECT jsonb_agg(jsonb_build_object(
         'recurrence_value',x.recurrence_value,'recurrence_value_type',x.recurrence_value_type,
         'recurrence_tzid',x.recurrence_tzid,'status',x.occurrence_status,
         'start',x.replacement_fields->'start','end',x.replacement_fields->'end',
         'title',x.replacement_fields->'title','description',x.replacement_fields->'description',
         'location',x.replacement_fields->'location'))
        FROM hkc.event_occurrence_exceptions x WHERE x.event_id=e.id),'[]'::jsonb) AS exceptions
FROM hkc.events e
JOIN hkc.communities c ON c.id=e.community_id AND c.archived_at IS NULL
JOIN hkc.organizations o ON o.id=e.primary_host_id AND o.archived_at IS NULL
JOIN hkc.event_schedules s ON s.event_id=e.id
LEFT JOIN hkc.venues v ON v.id=e.venue_id AND v.archived_at IS NULL
WHERE e.publication_state='published';
REVOKE ALL ON hkc.public_calendar_events FROM PUBLIC;
GRANT SELECT ON hkc.public_calendar_events TO hkc_catalog_reader;
COMMENT ON VIEW hkc.public_calendar_events IS 'Only published community event content and explicit occurrence override fields; no unreviewed sources, raw payloads or internal IDs.';
COMMIT;
