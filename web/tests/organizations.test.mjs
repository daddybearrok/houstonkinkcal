import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { readMigrations,applyPending } from '../scripts/migration-core.mjs';
import { safePublicUrl } from '../lib/public-links.mjs';

test('organization directory preserves public profile fields and ordered links without exposing raw source data',async()=>{
  const db=new PGlite();
  try {
    await applyPending(db,await readMigrations(new URL('../../database/migrations/',import.meta.url)));
    await db.exec(await readFile(new URL('../../database/fixtures/calendar-demo.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../../database/fixtures/organization-demo-links.sql',import.meta.url),'utf8'));
    await db.exec("UPDATE hkc.organizations SET icon_url='https://example.com/icon.png' WHERE slug='demo-social'; CREATE ROLE hkc_catalog_login LOGIN; GRANT hkc_catalog_reader TO hkc_catalog_login; SET ROLE hkc_catalog_login");
    const rows=(await db.query('SELECT * FROM hkc.public_organizations ORDER BY slug')).rows;
    assert.equal(rows.length,2);
    const host=rows.find(x=>x.slug==='demo-social');
    assert.equal(host.name,'Sample Social Club');
    assert.equal(host.icon_url,'https://example.com/icon.png');
    assert.deepEqual(host.links.map(l=>l.label),['Example website','Example social profile']);
    assert.equal(host.verified,false);
    assert(!('id' in host));assert(!('event_sources' in host));
    await assert.rejects(()=>db.query('SELECT * FROM hkc.organization_links'),e=>e.code==='42501');
    await assert.rejects(()=>db.query('SELECT * FROM hkc.sources'),e=>e.code==='42501');
    await db.exec("RESET ROLE; UPDATE hkc.organizations SET archived_at=now() WHERE slug='demo-social'; SET ROLE hkc_catalog_login");
    assert.equal((await db.query('SELECT * FROM hkc.public_organizations')).rows.length,1);
  }finally{await db.close();}
});
test('public links reject executable protocols, embedded credentials and non-HTTPS icons',()=>{
  assert.equal(safePublicUrl('https://example.com/org'),'https://example.com/org');
  assert.equal(safePublicUrl('javascript:alert(1)'),null);
  assert.equal(safePublicUrl('https://user:password@example.com/'),null);
  assert.equal(safePublicUrl('http://example.com/icon.png',true),null);
});

test('legacy profile preparation preserves icon, description, color and social link labels, excludes collector config',async()=>{
  const {prepareLegacyOrganizations}=await import('../scripts/prepare-legacy-organizations.mjs');
  const [o]=prepareLegacyOrganizations([{name:'Example Org',icon:'https://example.com/icon.png',description:'Profile text',color:'#112233',links:[{label:'Facebook',url:'https://example.com/facebook'}],event_sources:[{secret:'never output'}]}]);
  assert.deepEqual(o,{slug:'example-org',name:'Example Org',description:'Profile text',color:'#112233',iconUrl:'https://example.com/icon.png',links:[{label:'Facebook',url:'https://example.com/facebook',sortOrder:0}]});
  assert(!JSON.stringify(o).includes('never output'));
  assert.throws(()=>prepareLegacyOrganizations([{name:'Example Org'},{name:'Example-Org'}]),/duplicate/);
});
