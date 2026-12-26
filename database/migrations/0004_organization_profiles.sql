-- Organization public-profile/links contract, preserving the legacy linktree data.
BEGIN;
ALTER TABLE hkc.organizations ADD COLUMN icon_url text CHECK (icon_url IS NULL OR icon_url ~ '^https://');
CREATE VIEW hkc.public_organizations WITH (security_barrier=true) AS
SELECT c.slug AS community_slug, o.slug, o.name, o.description, o.color, o.icon_url,
       o.verified_at IS NOT NULL AS verified,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('label',l.label,'url',l.url) ORDER BY l.sort_order,l.label)
                 FROM hkc.organization_links l
                 WHERE l.organization_id=o.id AND l.url ~ '^https?://'),'[]'::jsonb) AS links
FROM hkc.organizations o
JOIN hkc.communities c ON c.id=o.community_id AND c.archived_at IS NULL
WHERE o.archived_at IS NULL;
REVOKE ALL ON hkc.public_organizations FROM PUBLIC;
GRANT SELECT ON hkc.public_organizations TO hkc_catalog_reader;
COMMENT ON VIEW hkc.public_organizations IS 'Public organization directory and linktree only, excludes source configuration and internal identity.';
COMMIT;
