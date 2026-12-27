import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

let db, houston, another, host, otherHost, event, secondEvent, source, otherSource;
const query = (sql, args = []) => db.query(sql, args);
const insert = async (sql, args = []) => (await query(sql, args)).rows[0].id;
const rejects = (sql, args, code) => assert.rejects(() => query(sql,args), error => error.code === code);
const newEvent = (community, org, slug, uid) => insert(
  'INSERT INTO hkc.events(community_id,primary_host_id,slug,ical_uid,title) VALUES($1,$2,$3,$4,$3) RETURNING id',
  [community,org,slug,uid]);
const newSource = (community, org, name) => insert(
  "INSERT INTO hkc.sources(community_id,organization_id,name,source_kind,source_url) VALUES($1,$2,$3,'ics','https://example.invalid/calendar.ics') RETURNING id",
  [community,org,name]);

before(async () => {
  db = new PGlite();
  await db.exec(await readFile(new URL('../../database/migrations/0001_core_catalog.sql', import.meta.url), 'utf8'));
  const rows = (await query('SELECT * FROM hkc.communities')).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].slug, 'houston');
  assert.equal(rows[0].timezone, 'America/Chicago');
  houston = rows[0].id;
  assert.equal((await query('SELECT COUNT(*)::int AS count FROM hkc.sources')).rows[0].count,0);
  another = await insert("INSERT INTO hkc.communities(slug,name,timezone) VALUES('test-community','Synthetic second community','America/Chicago') RETURNING id");
  host = await insert("INSERT INTO hkc.organizations(community_id,slug,name) VALUES($1,'test-host','Test host') RETURNING id",[houston]);
  otherHost = await insert("INSERT INTO hkc.organizations(community_id,slug,name) VALUES($1,'test-host','Test host') RETURNING id",[another]);
  event = await newEvent(houston,host,'test-event','legacy-uid@example.invalid');
  secondEvent = await newEvent(houston,host,'test-event-two','second-uid@example.invalid');
  source = await newSource(houston,host,'Test source');
  otherSource = await newSource(houston,host,'Second test source');
});
after(async () => { if (db) await db.close(); });

test('Houston seed, stable UID and safe publication and source defaults', async () => {
  const rows = (await query('SELECT publication_state,ical_uid FROM hkc.events WHERE id=$1',[event])).rows;
  assert.deepEqual(rows,[{publication_state:'draft',ical_uid:'legacy-uid@example.invalid'}]);
  assert.equal((await query('SELECT enabled FROM hkc.sources WHERE id=$1',[source])).rows[0].enabled,false);
  await rejects('UPDATE hkc.sources SET enabled=true WHERE id=$1',[source],'23514');
  await assert.rejects(() => newEvent(houston,host,'duplicate','legacy-uid@example.invalid'), error => error.code==='23505');
});
test('cross-community host and category links are rejected', async () => {
  await assert.rejects(() => newEvent(houston,otherHost,'bad-host','bad@example.invalid'), error => error.code==='23503');
  const category = await insert("INSERT INTO hkc.categories(community_id,slug,name) VALUES($1,'test-category','Test category') RETURNING id",[another]);
  await rejects('INSERT INTO hkc.event_categories(community_id,event_id,category_id) VALUES($1,$2,$3)',[houston,event,category],'23503');
});
test('all-day schedules require a later exclusive end date', async () => {
  const sql = "INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_date,end_date) VALUES($1,$2,'date',$3,$4)";
  await rejects(sql,[houston,event,'2026-12-26',null],'23514');
  await rejects(sql,[houston,event,'2026-12-26','2026-12-26'],'23514');
  await query(sql,[houston,event,'2026-12-26','2026-12-27']);
});
test('local recurring schedules preserve wall time, TZID and RRULE', async () => {
  const sql = "INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_instant,end_instant,local_start,local_end,timezone_id,rrule) VALUES($1,$2,'tzid',$3,$4,$5,$6,$7,$8)";
  const args = [houston,secondEvent,'2026-12-27T01:00:00Z','2026-12-27T03:00:00Z','2026-12-26 19:00','2026-12-26 21:00','America/Chicago','FREQ=WEEKLY'];
  await rejects(sql,[...args.slice(0,6),null,args[7]],'23514');
  await query(sql,args);
  const [row] = (await query("SELECT local_start::text,timezone_id,rrule FROM hkc.event_schedules WHERE event_id=$1",[secondEvent])).rows;
  assert.deepEqual(row,{local_start:'2026-12-26 19:00:00',timezone_id:'America/Chicago',rrule:'FREQ=WEEKLY'});
});
test('occurrence cancellations keep their recurrence identity and reject duplicates', async () => {
  const sql = "INSERT INTO hkc.event_occurrence_exceptions(community_id,event_id,recurrence_identity,recurrence_value,recurrence_value_type,recurrence_tzid,occurrence_status) VALUES($1,$2,$3,$4,'tzid','America/Chicago','cancelled')";
  const args = [houston,secondEvent,'TZID:America/Chicago:20270102T190000','20270102T190000'];
  await query(sql,args);
  await rejects(sql,args,'23505');
  assert.equal((await query('SELECT occurrence_status FROM hkc.event_occurrence_exceptions WHERE event_id=$1',[secondEvent])).rows[0].occurrence_status,'cancelled');
});
test('snapshots and observations are idempotency-keyed and source-scoped', async () => {
  const sql = "INSERT INTO hkc.source_snapshots(community_id,source_id,snapshot_key,collected_at,outcome) VALUES($1,$2,'test-run',now(),'complete') RETURNING id";
  const snap = await insert(sql,[houston,source]);
  await rejects(sql,[houston,source],'23505');
  const sourceEventSql = "INSERT INTO hkc.source_events(community_id,source_id,external_key,external_uid) VALUES($1,$2,'uid-1','uid-1') RETURNING id";
  const se = await insert(sourceEventSql,[houston,source]);
  const unrelated = await insert(sourceEventSql,[houston,otherSource]);
  const observation = "INSERT INTO hkc.source_observations(community_id,source_id,snapshot_id,source_event_id,normalized_data) VALUES($1,$2,$3,$4,'{\"title\":\"Synthetic event\"}')";
  await query(observation,[houston,source,snap,se]);
  await rejects(observation,[houston,source,snap,se],'23505');
  await rejects(observation,[houston,source,snap,unrelated],'23503');
  const link = 'INSERT INTO hkc.event_source_links(community_id,event_id,source_event_id) VALUES($1,$2,$3)';
  await query(link,[houston,event,se]);
  await rejects(link,[houston,secondEvent,se],'23505');
});
