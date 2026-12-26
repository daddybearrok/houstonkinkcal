// Calendar occurrences are calculated in the series' wall-clock timezone, then
// converted to instants. Date-only events keep their exclusive calendar dates.
import { DateTime } from 'luxon';
import * as rr from 'rrule';
// Node exposes the CJS build under default; Next bundles the ESM named export.
const rrulestr = rr.rrulestr ?? Reflect.get(rr,'default')?.rrulestr;
export const CALENDAR_ZONE='America/Chicago';
const MAX_RANGE_DAYS=93, MAX_OCCURRENCES=2500;
const dateOnly=/^\d{4}-\d{2}-\d{2}$/;
const isoInstant=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;
const toIso = dt => dt.toUTC().toISO({suppressMilliseconds:true});
function valid(dt) { if (!dt.isValid) throw Error('Invalid calendar date'); return dt; }
function parse(value, zone) {
  if (typeof value !== 'string') throw Error('Invalid date value');
  let s=value.trim().replace(' ','T');
  s=s.replace(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/,(_,y,m,d,h,mi,se,z)=>y+'-'+m+'-'+d+(h?'T'+h+':'+mi+':'+se+(z||''):''));
  return valid(DateTime.fromISO(s,{zone,setZone:false}));
}
function pseudo(dt) { return dt.setZone('UTC',{keepLocalTime:true}); }
function real(dt, zone) { return valid(dt.setZone(zone,{keepLocalTime:true})); }
function recurrenceKey(value, zone) { return pseudo(parse(value,zone)).toISO({suppressMilliseconds:true}); }
export function calendarRange(start,end) {
  if(typeof start!=='string'||typeof end!=='string'||!isoInstant.test(start)||!isoInstant.test(end)) throw Error('Use ISO dates with timezone offsets');
  const a=parse(start,CALENDAR_ZONE), b=parse(end,CALENDAR_ZONE);
  if(b<=a || b.diff(a,'days').days>MAX_RANGE_DAYS) throw Error('Calendar range is invalid');
  return {start:a,end:b,startInstant:toIso(a),endInstant:toIso(b),startDate:a.toISODate(),endDate:b.toISODate()};
}
function safeLink(s) { try {const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;} catch {return null;} }
function toOutput(row, start, end, allDay, key, exception) {
  const status=row.event_status==='cancelled'?'cancelled':exception?.status??row.event_status;
  const title=typeof exception?.title==='string'?exception.title:row.title;
  const host=row.host;
  return {
    id:row.slug+':'+key, title:(status==='cancelled'?'Cancelled · ':'')+title,
    start:allDay?start.toISODate():toIso(start), end:allDay?end.toISODate():toIso(end), allDay,
    backgroundColor:'#293541',borderColor:/^#[0-9a-f]{6}$/i.test(host?.color??'')?host.color:'#d4f36b',textColor:'#f8f6f2',
    classNames:status==='cancelled'?['hkc-cancelled']:[],
    extendedProps:{
      slug:row.slug, title, description:typeof exception?.description==='string'?exception.description:row.description,
      host, cohosts:row.cohosts??[], venue:row.venue??null, categories:row.categories??[], interests:row.interests??[],
      location:typeof exception?.location==='string'?exception.location:row.location_text,
      status, originalUrl:safeLink(row.original_url), registrationUrl:safeLink(row.registration_url),
      ageRestriction:row.age_restriction, admission:row.admission_kind, price:row.admission_price, currency:row.admission_currency,
      recurring:Boolean(row.rrule||(row.rdates?.length)), recurrenceKey:key
    }
  };
}
function overlap(s,e,allDay,range) {
  if(allDay) return s.toISODate()<range.endDate && e.toISODate()>range.startDate;
  return s<range.end && (e>s?e>range.start:s>=range.start);
}
export function expandSeries(row, range) {
  const allDay=row.time_basis==='date';
  const zone=allDay?'UTC':row.time_basis==='utc'?'UTC':row.timezone_id;
  if(!zone) throw Error('Missing timezone');
  const start=parse(allDay?row.start_date:(row.time_basis==='utc'?row.start_instant:row.local_start),zone);
  const end=parse(allDay?row.end_date:(row.time_basis==='utc'?row.end_instant:row.local_end),zone);
  const duration=pseudo(end).toMillis()-pseudo(start).toMillis();
  if(duration<0||(allDay&&duration===0)) throw Error('Invalid duration');
  const startWall=pseudo(start);
  const rangeBegin=allDay?parse(range.startDate,'UTC'):pseudo(range.start.setZone(zone));
  const rangeEnd=allDay?parse(range.endDate,'UTC'):pseudo(range.end.setZone(zone));
  const keys=new Map([[startWall.toISO({suppressMilliseconds:true}),startWall]]);
  const exceptions=new Map();
  for(const ex of row.exceptions??[]) {
    const exZone=ex.recurrence_value_type==='utc'?'UTC':ex.recurrence_tzid||zone;
    const dt=parse(ex.recurrence_value,exZone).setZone(zone);
    const wall=pseudo(dt);
    const key=wall.toISO({suppressMilliseconds:true});
    // Include moved instances whose original start is outside the visible interval.
    exceptions.set(key,ex); keys.set(key,wall);
  }
  if(row.rrule) {
    let rule=String(row.rrule).trim().replace(/^RRULE:/i,'');
    if(!/(?:^|;)FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;|$)/i.test(rule) || /[\r\n]/.test(rule)) throw Error('Unsupported recurrence rule');
    // RRULE UTC UNTIL must be expressed in the same pseudo-wall coordinate system.
    rule=rule.replace(/UNTIL=(\d{8}T\d{6}Z)/i,(_,u)=>'UNTIL='+parse(u,zone).toFormat("yyyyMMdd'T'HHmmss"));
    const r=rrulestr(rule,{dtstart:startWall.toJSDate()});
    let limited=false;
    const occurrences=r.between(rangeBegin.minus({milliseconds:duration}).toJSDate(),rangeEnd.toJSDate(),true,(_,i)=>{
      if(i>=MAX_OCCURRENCES){limited=true;return false;}return true;
    });
    if(limited) throw Error('Too many occurrences');
    for(const d of occurrences) {
      const dt=DateTime.fromJSDate(d,{zone:'UTC'});
      keys.set(dt.toISO({suppressMilliseconds:true}),dt);
    }
  }
  for(const d of row.rdates??[]) {const dt=pseudo(parse(d,zone));keys.set(dt.toISO({suppressMilliseconds:true}),dt);}
  const excluded=new Set((row.exdates??[]).map(d=>recurrenceKey(d,zone)));
  if(keys.size>MAX_OCCURRENCES) throw Error('Too many occurrences');
  const results=[];
  for(const [key,wall] of keys) {
    const exception=exceptions.get(key);
    if(excluded.has(key)&&!exception) continue;
    let s=real(wall,zone), e=real(wall.plus({milliseconds:duration}),zone);
    // The stored first occurrence is authoritative for ambiguous/folded wall times.
    if (!allDay && key===startWall.toISO({suppressMilliseconds:true}) && row.start_instant && row.end_instant) {
      s=parse(row.start_instant,zone);e=parse(row.end_instant,zone);
    }
    // Ingest contract: replacements are ISO date-only (all-day) or explicit ISO
    // instants (timed); both start and end are required for a schedule override.
    if(exception?.start!=null||exception?.end!=null) {
      const validReplacement=allDay?dateOnly:isoInstant;
      if(!validReplacement.test(exception.start??'')||!validReplacement.test(exception.end??'')) throw Error('Invalid exception schedule');
      s=parse(exception.start,zone);e=parse(exception.end,zone);
      if(e<s||(allDay&&e.toMillis()===s.toMillis())) throw Error('Invalid exception duration');
    }
    if(overlap(s,e,allDay,range)) results.push(toOutput(row,s,e,allDay,key,exception));
  }
  return results;
}
export function expandCalendar(rows, range) {
  const events=[];let omitted=0;
  for(const row of rows) {
    try{const next=expandSeries(row,range);if(events.length+next.length>MAX_OCCURRENCES) throw Error('Calendar capacity exceeded');events.push(...next);}
    catch{omitted++;}
  }
  events.sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
  return {events,omitted};
}
