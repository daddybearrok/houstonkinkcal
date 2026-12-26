// Deliberately never fall back to the Marketplace owner or migration URL.
export function catalogConnection(env) {
  const value=env.HKC_CATALOG_DATABASE_URL;
  const host=env.HKC_CATALOG_EXPECTED_HOST;
  if (!value || !host) return null;
  try {
    const parsed=new URL(value);
    if (!['postgres:','postgresql:'].includes(parsed.protocol) || parsed.hostname!==host ||
      !parsed.hostname.includes('-pooler.') || decodeURIComponent(parsed.username)!=='hkc_catalog_login' ||
      !parsed.password || !['require','verify-full'].includes(parsed.searchParams.get('sslmode'))) return null;
    return value;
  } catch { return null; }
}

export const catalogReadySql = `
      SELECT current_user = 'hkc_catalog_login'
        AND pg_has_role(current_user, 'hkc_catalog_reader', 'MEMBER')
        AND NOT EXISTS (
          SELECT 1 FROM pg_roles WHERE rolname=current_user
          AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_roles WHERE rolname='neon_superuser'
          AND pg_has_role(current_user, oid, 'MEMBER')
        )
        AND NOT has_schema_privilege(current_user,'hkc','CREATE')
        AND has_table_privilege(current_user,'hkc.public_calendar_events','SELECT')
        AND has_table_privilege(current_user,'hkc.public_organizations','SELECT')
        AND NOT EXISTS (
          SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname='hkc' AND c.relkind IN ('r','p')
          AND has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        )
        AND EXISTS (SELECT 1 FROM hkc.public_communities WHERE slug='houston' AND timezone='America/Chicago')
        AS ready
    `;
