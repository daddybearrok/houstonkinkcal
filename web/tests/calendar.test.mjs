import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { expandCalendar, expandSeries, calendarRange } from '../lib/calendar.mjs';
import { readMigrations, applyPending } from '../scripts/migration-core.mjs';

const series={
  slug:'series',title:'Sample weekly',description:'Demo only',event_status:'confirmed',
  host:{slug:'demo',name:'Demo',color:'#D4F36B'},cohosts:[],categories:[],interests:[],
  time_basis:'tzid',timezone_id:'America/Chicago',local_start:'2026-03-01 19:00:00',local_end:'2026-03-01 21:00:00',
  rrule:'FREQ=WEEKLY;COUNT=4',rdates:[],exdates:[],exceptions:[]
};
const range=calendarRange('2026-03-01T00:00:00-06:00','2026-03-31T00:00:00-05:00');

test('weekly events maintain Houston wall time across spring DST',()=>{
  const events=expandSeries(series,range);
  assert.deepEqual(events.map(x=>x.start),['2026-03-02T01:00:00Z','2026-03-09T00:00:00Z','2026-03-16T00:00:00Z','2026-03-23T00:00:00Z']);
  assert.equal(events[1].end,'2026-03-09T02:00:00Z');
});
test('exdates, rdates, cancellation and an occurrence reschedule',()=>{
  const input={...series,exdates:['20260308T190000'],rdates:['20260325T190000'],exceptions:[
    {recurrence_value:'20260315T190000',recurrence_value_type:'tzid',recurrence_tzid:'America/Chicago',status:'cancelled'},
    {recurrence_value:'20260322T190000',recurrence_value_type:'tzid',recurrence_tzid:'America/Chicago',status:'confirmed',start:'2026-03-24T20:00:00-05:00',end:'2026-03-24T21:00:00-05:00',title:'Moved event'}
  ]};
  const {events,omitted}=expandCalendar([input],range);
  assert.equal(omitted,0);assert.equal(events.length,4);
  assert.equal(events[1].extendedProps.status,'cancelled');assert.equal(events[2].title,'Moved event');
  assert.equal(events[2].start,'2026-03-25T01:00:00Z');
  assert.equal(events[3].start,'2026-03-26T00:00:00Z');
});
test('all-day dates remain date-only and exclusive, including multi-day range overlap',()=>{
  const input={...series,time_basis:'date',timezone_id:null,start_date:'2026-03-06',end_date:'2026-03-09',rrule:null};
  const events=expandSeries(input,calendarRange('2026-03-08T00:00:00-06:00','2026-03-09T00:00:00-05:00'));
  assert.deepEqual(events.map(({start,end,allDay})=>({start,end,allDay})),[{start:'2026-03-06',end:'2026-03-09',allDay:true}]);
});
test('calendar rejects oversized window and warns on unsupported recurrence rather than silently skewing',()=>{
  assert.throws(()=>calendarRange('2026-01-01T00:00:00-06:00','2027-01-01T00:00:00-06:00'));
  assert.throws(()=>calendarRange('2026-03-01','2026-03-02'));
  const output=expandCalendar([{...series,rrule:'FREQ=SECONDLY'}],range);
  assert.deepEqual(output,{events:[],omitted:1});
});
test('public projection returns only published synthetic events; reader cannot access raw tables',async()=>{
  const db=new PGlite();
  try {
    await applyPending(db,await readMigrations(new URL('../../database/migrations/',import.meta.url)));
    await db.exec(await readFile(new URL('../../database/fixtures/calendar-demo.sql',import.meta.url),'utf8'));
    await db.exec('CREATE ROLE hkc_catalog_login LOGIN; GRANT hkc_catalog_reader TO hkc_catalog_login; SET ROLE hkc_catalog_login');
    const rows=(await db.query('SELECT * FROM hkc.public_calendar_events ORDER BY slug')).rows;
    assert.equal(rows.length,4);assert(rows.every(r=>r.title.startsWith('DEMO')));
    assert.equal(rows.find(r=>r.slug==='demo-weekly').exceptions[0].status,'cancelled');
    assert(rows.every(r=>!('id'in r)&&!('publication_state'in r)&&!('ical_uid'in r)));
    await assert.rejects(()=>db.query('SELECT * FROM hkc.events'),e=>e.code==='42501');
    await assert.rejects(()=>db.query('SELECT * FROM hkc.sources'),e=>e.code==='42501');
    assert.equal((await db.query("SELECT has_table_privilege(current_user,'hkc.public_calendar_events','UPDATE') AS can_write")).rows[0].can_write,false);
    await assert.rejects(()=>db.query("UPDATE hkc.public_calendar_events SET title='hacked'"),e=>['42501','55000'].includes(e.code));
  } finally {await db.close();}
});
