import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';

const baseTables = ['categories','communities','event_categories','event_cohosts','event_interests',
  'event_occurrence_exceptions','event_schedules','event_source_links','events','interests',
  'organization_links','organization_types','organizations','source_events','source_observations',
  'source_snapshots','sources','venues'].sort();
export const verifiedBaselineSha = '104a3afe6010ebd1e2506a67bf04a13e150ecf415555c7d0c244fe972bc23bbd';

export async function readMigrations(directory) {
  const files = (await readdir(directory)).filter(f => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  if (!files.length || files[0].slice(0,4) !== '0001') throw new Error('Missing initial migration.');
  const migrations = [];
  for (const file of files) {
    const text = await readFile(new URL(file, directory), 'utf8');
    const version = file.slice(0,4);
    if (Number(version) !== migrations.length + 1) throw new Error('Non-contiguous or duplicate migration versions.');
    const begin = /^BEGIN;\r?$/m;
    const commit = /\r?\nCOMMIT;\s*$/;
    if (!begin.test(text) || !commit.test(text)) throw new Error('Migration must have outer transaction delimiters.');
    const body = text.replace(begin, '').replace(commit, '');
    migrations.push({version,file,body,sha:createHash('sha256').update(text).digest('hex')});
  }
  return migrations;
}

export async function transaction(db, operation) {
  await db.exec('BEGIN');
  try {
    const result = await operation();
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}

export async function ensureLedger(db) {
  await transaction(db, async () => {
    await db.exec(`CREATE SCHEMA IF NOT EXISTS hkc_migrations;
      REVOKE ALL ON SCHEMA hkc_migrations FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS hkc_migrations.applied (
        version text PRIMARY KEY CHECK (version ~ '^[0-9]{4}$'),
        filename text NOT NULL,
        sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
        method text NOT NULL CHECK (method IN ('runner','verified_baseline','reviewed_manual')),
        applied_at timestamptz NOT NULL DEFAULT now()
      );
      REVOKE ALL ON hkc_migrations.applied FROM PUBLIC;`);
  });
}

export async function ledgerRows(db) {
  const exists = (await db.query("SELECT to_regclass('hkc_migrations.applied') IS NOT NULL AS present")).rows[0].present;
  return exists ? (await db.query('SELECT version,filename,sha256,method FROM hkc_migrations.applied ORDER BY version')).rows : [];
}

export function validateHistory(migrations, applied) {
  for (let i=0;i<applied.length;i++) {
    const m=migrations[i], a=applied[i];
    if (!m || m.version!==a.version || m.file!==a.filename || m.sha!==a.sha256)
      throw new Error('Migration ledger differs from checked-in files; execution stopped.');
  }
  return migrations.slice(applied.length);
}

async function record(db, m, method) {
  await db.query('INSERT INTO hkc_migrations.applied(version,filename,sha256,method) VALUES ($1,$2,$3,$4)',[m.version,m.file,m.sha,method]);
}
async function hkcExists(db) {
  return (await db.query("SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname='hkc') AS present")).rows[0].present;
}

export async function applyPending(db,migrations) {
  await ensureLedger(db);
  const applied=await ledgerRows(db);
  const pending=validateHistory(migrations,applied);
  if (!applied.length && await hkcExists(db)) throw new Error('Untracked HKC schema exists. Do not rerun 0001; independently verify and baseline it.');
  for (const m of pending) {
    await transaction(db,async()=>{
      await db.exec(m.body);
      await record(db,m,'runner');
    });
  }
  return pending.map(m=>m.version);
}

// This one-time exception is only for the documented, manually applied 0001 development migration.
// A catalog-shape check is not proof of identical DDL: use only with independent operator attestation.
export async function baselineVerifiedInitial(db,migrations,attestation) {
  const initial=migrations[0];
  if (initial?.version!=='0001' || initial.sha!==verifiedBaselineSha || attestation!==verifiedBaselineSha)
    throw new Error('Explicit verified 0001 checksum attestation is required.');
  await ensureLedger(db);
  await transaction(db,async()=>{
    const rows=await ledgerRows(db);
    if (rows.length) throw new Error('Baseline requires an empty ledger.');
    const names=(await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema='hkc' AND table_type='BASE TABLE' ORDER BY table_name")).rows.map(r=>r.table_name);
    if (JSON.stringify(names)!==JSON.stringify(baseTables)) throw new Error('Existing catalog does not match the verified initial table set.');
    const seed=(await db.query("SELECT count(*)::int AS n FROM hkc.communities WHERE slug='houston' AND timezone='America/Chicago'")).rows[0].n;
    const empty=(await db.query("SELECT (SELECT count(*) FROM hkc.events) + (SELECT count(*) FROM hkc.sources) AS n")).rows[0].n;
    if (Number(seed)!==1 || Number(empty)!==0) throw new Error('Baseline expects the documented empty development catalog and Houston seed.');
    await record(db,initial,'verified_baseline');
  });
}
