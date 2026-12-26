-- HKC 2.0 development: isolate the initial public catalog reader.
-- No LOGIN credentials or worker/admin write permissions are provisioned here.
BEGIN;
CREATE ROLE hkc_catalog_reader NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS;
CREATE ROLE hkc_worker NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS;

-- No direct table grants: the reader sees only this intentionally public projection.
CREATE VIEW hkc.public_communities WITH (security_barrier = true) AS
SELECT slug, name, timezone
FROM hkc.communities
WHERE archived_at IS NULL;

REVOKE ALL ON hkc.public_communities FROM PUBLIC;
GRANT USAGE ON SCHEMA hkc TO hkc_catalog_reader;
GRANT SELECT ON hkc.public_communities TO hkc_catalog_reader;
COMMENT ON VIEW hkc.public_communities IS 'Public non-archived geographic communities only. No underlying catalog, user or source access.';
COMMIT;
