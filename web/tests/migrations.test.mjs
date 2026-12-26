import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readMigrations, applyPending, ledgerRows, validateHistory, baselineVerifiedInitial, verifiedBaselineSha } from '../scripts/migration-core.mjs';
import { catalogConnection, catalogReadySql } from '../lib/catalog-config.mjs';

const migrations=await readMigrations(new URL('../../database/migrations/',import.meta.url));
const adapt=db=>({query:(q,p)=>db.query(q,p),exec:q=>db.exec(q)});
async function withDb(fn){
  const db=new PGlite();
  try { await fn(adapt(db)); } finally { await db.close(); }
}

test('versioned migrations are contiguous, transactional, and never reapplied',()=>withDb(async db=>{
  assert.deepEqual(await applyPending(db,migrations),['0001','0002','0003','0004']);
  assert.deepEqual(await applyPending(db,migrations),[]);
  const records=await ledgerRows(db);
  assert.equal(records.length,4);
  assert.equal(records[0].sha256,verifiedBaselineSha);
  assert.equal(records[1].method,'runner');
  assert.throws(()=>validateHistory(migrations,[{...records[0],sha256:'0'.repeat(64)}]),/differs/);
}));

test('restricted reader sees only the public view and cannot read or write tables',()=>withDb(async db=>{
  await applyPending(db,migrations);
  await db.exec("CREATE ROLE hkc_catalog_login LOGIN; GRANT hkc_catalog_reader TO hkc_catalog_login; SET ROLE hkc_catalog_login;");
  const publicRows=(await db.query('SELECT slug,name,timezone FROM hkc.public_communities')).rows;
  assert.deepEqual(publicRows,[{slug:'houston',name:'Houston',timezone:'America/Chicago'}]);
  assert.equal((await db.query(catalogReadySql)).rows[0].ready,true);
  await assert.rejects(()=>db.query('SELECT * FROM hkc.events'),e=>e.code==='42501');
  await assert.rejects(()=>db.query('SELECT * FROM hkc.sources'),e=>e.code==='42501');
  await assert.rejects(()=>db.query("UPDATE hkc.communities SET name='changed'"),e=>e.code==='42501');
  await assert.rejects(()=>db.query('SELECT * FROM hkc_migrations.applied'),e=>e.code==='42501');
  await assert.rejects(()=>db.exec('CREATE TABLE hkc.unapproved(id int)'),e=>e.code==='42501');
  await db.exec('RESET ROLE; GRANT SELECT ON hkc.events TO hkc_catalog_login; SET ROLE hkc_catalog_login;');
  assert.equal((await db.query(catalogReadySql)).rows[0].ready,false);
  await db.exec('RESET ROLE; REVOKE SELECT ON hkc.events FROM hkc_catalog_login; SET ROLE hkc_worker;');
  await assert.rejects(()=>db.query('SELECT * FROM hkc.events'),e=>e.code==='42501');
  await db.exec('RESET ROLE');
}));

test('manually applied initial migration is never automatically baselined',()=>withDb(async db=>{
  await db.exec(migrations[0].body);
  await assert.rejects(()=>applyPending(db,migrations),/Untracked HKC schema/);
  await assert.rejects(()=>baselineVerifiedInitial(db,migrations,'incorrect'),/attestation/);
  await baselineVerifiedInitial(db,migrations,verifiedBaselineSha);
  assert.equal((await ledgerRows(db))[0].method,'verified_baseline');
  assert.deepEqual(await applyPending(db,migrations),['0002','0003','0004']);
}));

test('failed migration rolls back its partial DDL and ledger entry',()=>withDb(async db=>{
  await applyPending(db,migrations);
  const bad={version:'0005',file:'0005_failure.sql',sha:'f'.repeat(64),body:'CREATE TABLE hkc.rollback_test(id int); SELECT missing_identifier;'};
  await assert.rejects(()=>applyPending(db,[...migrations,bad]));
  assert.equal((await db.query("SELECT to_regclass('hkc.rollback_test') IS NULL AS absent")).rows[0].absent,true);
  assert.equal((await ledgerRows(db)).length,4);
}));

test('runtime refuses broad or unconfirmed connections and accepts only its scoped pooled login',()=>{
  const url='postgresql://hkc_catalog_login:synthetic@ep-test-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require';
  const host='ep-test-pooler.us-east-1.aws.neon.tech';
  const configured={HKC_CATALOG_DATABASE_URL:url,HKC_CATALOG_EXPECTED_HOST:host};
  assert.equal(catalogConnection({DATABASE_URL:url}),null);
  assert.equal(catalogConnection({...configured,HKC_CATALOG_EXPECTED_HOST:'another.invalid'}),null);
  assert.equal(catalogConnection({...configured,HKC_CATALOG_DATABASE_URL:url.replace('hkc_catalog_login','owner')}),null);
  assert.equal(catalogConnection({...configured,HKC_CATALOG_DATABASE_URL:url.replace('-pooler',''),HKC_CATALOG_EXPECTED_HOST:host.replace('-pooler','')}),null);
  assert.equal(catalogConnection({...configured,HKC_CATALOG_DATABASE_URL:url.replace('sslmode=require','sslmode=disable')}),null);
  assert.equal(catalogConnection(configured),url);
});
