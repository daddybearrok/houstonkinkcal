// Dedicated direct connection only. Never invoked at build/deploy time.
import pg from 'pg';
import { readMigrations, ledgerRows, validateHistory, applyPending, baselineVerifiedInitial } from './migration-core.mjs';
const command=process.argv[2] ?? 'status';
const env=process.env;
const directory=new URL('../../database/migrations/',import.meta.url);
function getConnection() {
  if (env.HKC_MIGRATION_ENV!=='development') throw new Error('Only explicit development migrations are supported.');
  const raw=env.DATABASE_MIGRATION_URL;
  if (!raw || !env.HKC_MIGRATION_EXPECTED_HOST || !env.HKC_MIGRATION_EXPECTED_DATABASE) throw new Error('Missing direct migration connection or expected target.');
  const url=new URL(raw);
  if (!['postgres:','postgresql:'].includes(url.protocol) || url.hostname.includes('-pooler') || url.hostname!==env.HKC_MIGRATION_EXPECTED_HOST || decodeURIComponent(url.pathname.slice(1))!==env.HKC_MIGRATION_EXPECTED_DATABASE)
    throw new Error('Connection does not match the explicit direct development target.');
  if (env.HKC_MIGRATION_CONFIRM!==`${url.hostname}/${env.HKC_MIGRATION_EXPECTED_DATABASE}`) throw new Error('Explicit target confirmation is required.');
  if (url.searchParams.has('sslcert') || url.searchParams.has('sslkey') || url.searchParams.has('sslrootcert')) throw new Error('Unexpected TLS configuration.');
  url.searchParams.set('sslmode','verify-full');
  return new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:10000,statement_timeout:120000,lock_timeout:15000,application_name:'hkc-dev-migrator'});
}

let client,locked=false;
try {
  if (!['status','apply','baseline-0001'].includes(command)) throw new Error('Use status, apply or baseline-0001.');
  const migrations=await readMigrations(directory);
  client=getConnection();
  await client.connect();
  const db={query:(sql,params)=>client.query(sql,params),exec:sql=>client.query(sql)};
  const target=(await db.query('SELECT current_database() AS name')).rows[0].name;
  if (target!==env.HKC_MIGRATION_EXPECTED_DATABASE) throw new Error('Database identity mismatch.');
  await db.query('SELECT pg_advisory_lock($1::int,$2::int)',[728561,2001]);
  locked=true;
  if (command==='status') {
    const existing=await ledgerRows(db);
    console.log(JSON.stringify({applied:existing.map(r=>r.version),pending:validateHistory(migrations,existing).map(m=>m.version)}));
  } else if (command==='apply') {
    console.log(JSON.stringify({applied:await applyPending(db,migrations)}));
  } else {
    await baselineVerifiedInitial(db,migrations,env.HKC_BASELINE_0001_SHA256);
    console.log('Verified development baseline 0001 recorded.');
  }
} catch (error) {
  // Never emit connection strings, SQL parameters, or remote error details.
  const code=typeof error?.code==='string' && /^[0-9A-Z]{5}$/.test(error.code)?error.code:'local';
  console.error(`Migration stopped (${code}). Review configuration, history and the database privately before retrying.`);
  process.exitCode=1;
} finally {
  if (client) {
    if (locked) { try { await client.query('SELECT pg_advisory_unlock($1::int,$2::int)',[728561,2001]); } catch {} }
    await client.end().catch(()=>{});
  }
}
