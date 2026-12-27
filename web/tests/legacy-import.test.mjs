import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readMigrations,applyPending} from '../scripts/migration-core.mjs';
import {prepareLegacyOrganizations} from '../scripts/prepare-legacy-organizations.mjs';
import {parseSnapshot,prepareCatalog,importSql} from '../scripts/import-legacy-catalog.mjs';
import {expandCalendar,calendarRange} from '../lib/calendar.mjs';
const profiles=prepareLegacyOrganizations([{name:'Test Club',color:'#abcdef',icon:'https://example.com/icon',links:[{label:'Website',url:'https://example.org/'}]}]);
const event=(uid,start,end,extra='')=>`BEGIN:VEVENT\nUID:${uid}\nX-HKC-HOST:Test Club\nSUMMARY:Test\\, event\nDESCRIPTION:First\\n second line\nLOCATION:Sample venue\nDTSTART${start}\nDTEND${end}\nSTATUS:CONFIRMED\nSEQUENCE:2\nDTSTAMP:20260901T000000Z\n${extra}END:VEVENT\n`;
const snap=(...records)=>parseSnapshot('BEGIN:VCALENDAR\n'+records.join('')+'END:VCALENDAR\n');
const past=event('past',' :20260903T000000Z'.trim(),':20260903T020000Z');
const missing=event('future',':20270103T000000Z',':20270103T020000Z');
const master=event('repeat',';TZID=America/Chicago:20261028T190000',';TZID=America/Chicago:20261028T210000','RRULE:FREQ=WEEKLY;COUNT=3\n');
const moved=event('repeat',';TZID=America/Chicago:20261105T190000',';TZID=America/Chicago:20261105T210000','RECURRENCE-ID;TZID=America/Chicago:20261104T190000\n');
test('prepare legacy snapshot preserves identity, local recurrence, matches exceptions, and holds missing future data',()=>{
  const plan=prepareCatalog(profiles,snap(master,moved),[snap(past,missing,master)],'2026-12-27T00:00:00');
  assert.equal(plan.summary.events,3);
  assert.equal(plan.summary.currentComponents,2);
  assert.equal(plan.summary.pending,1);
  assert.equal(plan.summary.exceptions,1);
  const repeat=plan.events.find(e=>e.uid==='repeat');
  assert.equal(repeat.s.local_start,'2026-10-28 19:00:00');
  assert.equal(repeat.s.start_instant,'2026-10-29T00:00:00Z');
  assert.equal(repeat.exceptions[0].fields.start,'2026-11-06T01:00:00Z');
  assert.equal(repeat.title,'Test, event');
  assert.equal(plan.events.find(e=>e.uid==='future').publication,'pending');
  assert.equal(plan.events.find(e=>e.uid==='past').publication,'published');
  assert.throws(()=>prepareCatalog(profiles,snap(event('private',':20260903T000000Z',':20260903T020000Z','CLASS:PRIVATE\n')),[],'2026-12-27'),/Non-public/);
});
test('atomic initial import preserves source UID, exposes public rows only, and rejects a second import',async()=>{
  const db=new PGlite();
  try{
    await applyPending(db,await readMigrations(new URL('../../database/migrations/',import.meta.url)));
    const plan=prepareCatalog(profiles,snap(master,moved),[snap(past,missing,master)],'2026-12-27T00:00:00');
    await db.exec(importSql(plan));
    const r=(await db.query('SELECT ical_uid,publication_state FROM hkc.events ORDER BY ical_uid')).rows;
    assert.deepEqual(r,[{ical_uid:'future',publication_state:'pending'},{ical_uid:'past',publication_state:'published'},{ical_uid:'repeat',publication_state:'published'}]);
    const rows=(await db.query('SELECT * FROM hkc.public_calendar_events')).rows;
    assert.equal(rows.length,2);
    const occurrences=expandCalendar(rows,calendarRange('2026-11-01T05:00:00Z','2026-11-11T06:00:00Z'));
    assert.equal(occurrences.omitted,0);
    assert(occurrences.events.some(x=>x.start==='2026-11-06T01:00:00Z'));
    await assert.rejects(()=>db.exec(importSql(plan)),/fresh HKC development catalog/);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM hkc.events')).rows[0].n,3);
  }finally{await db.close();}
});
