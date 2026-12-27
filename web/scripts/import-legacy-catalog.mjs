// One-time import of already public legacy HKC calendar exports. No network,
// scraping, credentials or source activation. Review SQL and run against an
// explicitly confirmed isolated development catalog only.
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DateTime} from 'luxon';
import {prepareLegacyOrganizations} from './prepare-legacy-organizations.mjs';
import {safePublicUrl} from '../lib/public-links.mjs';
import {expandSeries,calendarRange} from '../lib/calendar.mjs';

const zone='America/Chicago';
const hash=value=>createHash('sha256').update(value).digest('hex');
const unescapeText=value=>String(value??'').replace(/\\([nN,;\\])/g,(_,ch)=>/[nN]/.test(ch)?'\n':ch);
const slugHash=(prefix,value)=>prefix+'-'+hash(value).slice(0,32);
const iso=t=>t.toUTC().toISO({suppressMilliseconds:true});
const local=t=>t.toFormat('yyyy-MM-dd HH:mm:ss');
const get=(properties,k)=>properties.get(k)?.[0]?.value;
function dateValue(prop) {
  if(!prop)throw Error('Missing schedule value');
  const {value,params}=prop;
  const match=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value);
  if(!match)throw Error('Unsupported ICS date/time');
  const [,y,m,d,h,min,s,z]=match;
  const date=y+'-'+m+'-'+d;
  const tzid=params.TZID;
  if((tzid&&tzid!==zone)||(tzid&&z)||(params.VALUE&&params.VALUE!==(h?'DATE-TIME':'DATE')))throw Error('Unsupported ICS value type/timezone');
  const basis=!h?'date':z?'utc':tzid?'tzid':'floating';
  const dt=DateTime.fromISO(date+(h?'T'+h+':'+min+':'+s+(z?'Z':''):''),{zone:basis==='date'||basis==='utc'?'UTC':zone});
  if(!dt.isValid||dt.toFormat(h?"yyyyMMdd'T'HHmmss":"yyyyMMdd")!==value.replace(/Z$/,''))throw Error('Invalid schedule wall time');
  return {value,basis,dt,tzid:tzid??null};
}
function property(line) {
  // Colons inside quoted parameters do not terminate the ICS property head.
  let quoted=false,index=-1;
  for(let i=0;i<line.length;i++){if(line[i]==='"')quoted=!quoted;if(line[i]===':'&&!quoted){index=i;break;}}
  if(index<0)throw Error('Malformed ICS property');
  const head=line.slice(0,index).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const name=head.shift().toUpperCase();
  const params=Object.fromEntries(head.map(p=>{const i=p.indexOf('=');if(i<1)throw Error('Invalid ICS parameter');return [p.slice(0,i).toUpperCase(),p.slice(i+1).replace(/^"|"$/g,'')];}));
  return {name,params,value:line.slice(index+1)};
}
export function parseSnapshot(text) {
  const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n[ \t]/g,'').replace(/\r\n/g,'\n').split('\n');
  const events=new Map();let properties=null;let calendarName='';
  for(const line of lines){
    if(line==='BEGIN:VEVENT'){if(properties)throw Error('Nested event');properties=new Map();continue;}
    if(line==='END:VEVENT'){
      if(!properties)throw Error('Unmatched VEVENT');
      const uid=get(properties,'UID');if(!uid)throw Error('Missing UID');
      const rec=properties.get('RECURRENCE-ID')?.[0];
      if(rec&&rec.params.RANGE)throw Error('Unsupported recurrence range');
      const rid=rec?dateValue(rec):null;
      const key=JSON.stringify([uid,rid?.value??'',rid?.basis??'',rid?.tzid??'']);
      const signature=JSON.stringify([...properties]);
      if(events.has(key)&&events.get(key).signature!==signature){
        const nonHost=p=>JSON.stringify([...p].filter(([k])=>!['ORGANIZER','X-HKC-HOST'].includes(k)));
        if(nonHost(events.get(key).properties)!==nonHost(properties))throw Error('Conflicting identities within snapshot');
        // Duplicate event from two host calendars. A later unambiguous
        // observation may resolve the host; otherwise keep pending.
        events.get(key).ambiguousHost=true;properties=null;continue;
      }
      events.set(key,{uid,rid,properties,calendarName,signature});properties=null;continue;
    }
    if(properties&&line){const p=property(line);if(!properties.has(p.name))properties.set(p.name,[]);properties.get(p.name).push(p);}
    else if(line.startsWith('X-WR-CALNAME:'))calendarName=unescapeText(line.slice(13));
  }
  if(properties||!events.size)throw Error('Unterminated or empty snapshot');
  return events;
}
function normalize(entry,profiles){
  const p=entry.properties;
  const cls=get(p,'CLASS');if(cls&&cls!=='PUBLIC')throw Error('Non-public event');
  const host=unescapeText(get(p,'X-HKC-HOST')??p.get('ORGANIZER')?.[0]?.params.CN??entry.calendarName).trim();
  const org=profiles.find(o=>o.name===host);if(!org)throw Error('Unknown organization');
  const title=unescapeText(get(p,'SUMMARY')).trim();if(!title)throw Error('Missing summary');
  const start=dateValue(p.get('DTSTART')?.[0]);const end=dateValue(p.get('DTEND')?.[0]);
  if(start.basis!==end.basis||end.dt<start.dt||(start.basis==='date'&&end.dt<=start.dt))throw Error('Invalid schedule range');
  const s={time_basis:start.basis,start_date:null,end_date:null,start_instant:null,end_instant:null,local_start:null,local_end:null,timezone_id:null,rrule:get(p,'RRULE')??null,rdates:[],exdates:[]};
  if(start.basis==='date'){s.start_date=start.dt.toISODate();s.end_date=end.dt.toISODate();}
  else {s.start_instant=iso(start.dt);s.end_instant=iso(end.dt);if(start.basis!=='utc'){s.local_start=local(start.dt);s.local_end=local(end.dt);s.timezone_id=zone;}}
  for(const [field,prop] of [['rdates','RDATE'],['exdates','EXDATE']])for(const item of p.get(prop)??[])for(const value of item.value.split(',')){
    const target=dateValue({...item,value});if(target.basis!==start.basis)throw Error('Date set basis mismatch');s[field].push(value);
  }
  const status=(get(p,'STATUS')??'CONFIRMED').toLowerCase();if(!['confirmed','tentative','cancelled'].includes(status))throw Error('Invalid status');
  const revision=Number(get(p,'SEQUENCE')??0);if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid sequence');
  const modified=p.get('LAST-MODIFIED')?.[0]??p.get('DTSTAMP')?.[0];
  if(modified&&dateValue(modified).basis!=='utc')throw Error('Invalid revision timestamp');
  const original=get(p,'URL');const originalUrl=original?safePublicUrl(original):null;
  if(original&&!originalUrl)throw Error('Invalid event URL');
  const location=unescapeText(get(p,'LOCATION')).trim()||null;
  return {uid:entry.uid,slug:slugHash('legacy',entry.uid),host:org.slug,title,description:unescapeText(get(p,'DESCRIPTION')),location,venue:location?slugHash('legacy-venue',location.toLowerCase()):null,originalUrl,status,revision,revisionAt:modified?iso(dateValue(modified).dt):null,s,exceptions:[]};
}
export function prepareCatalog(profiles,current,chronologicalSnapshots,asOf){
  // Most recent version of each UID/recurrence identity wins. The current
  // snapshot is authoritative for what it actually contains, never for absence.
  const history=new Map();const identitiesByUid=new Map();
  for(const snapshot of chronologicalSnapshots){for(const [k,v] of snapshot){history.set(k,v);}}
  for(const [k,v] of current)history.set(k,v);
  const currentUids=new Set([...current.values()].map(v=>v.uid));
  for(const [k,v] of history){
    // Do not reintroduce superseded archived exceptions for a current series.
    if(currentUids.has(v.uid)&&!current.has(k))continue;
    if(!identitiesByUid.has(v.uid))identitiesByUid.set(v.uid,[]);
    identitiesByUid.get(v.uid).push(v);
  }
  const cutoff=DateTime.fromISO(asOf,{zone});if(!cutoff.isValid)throw Error('Invalid explicit import cutoff');
  const events=[];const venues=new Map();let exceptions=0;
  for(const [uid,rows] of identitiesByUid){
    const masters=rows.filter(r=>!r.rid);if(masters.length!==1)throw Error('Orphan or ambiguous series');
    const master=normalize(masters[0],profiles);
    for(const e of rows.filter(r=>r.rid)){
      const ex=normalize(e,profiles);
      if(ex.host!==master.host||e.rid.basis!==master.s.time_basis||ex.s.time_basis!==master.s.time_basis)throw Error('Series exception host/time mismatch');
      master.exceptions.push({identity:[e.rid.basis,e.rid.tzid??'',e.rid.value].join(':'),value:e.rid.value,basis:e.rid.basis,tzid:e.rid.tzid,status:ex.status,fields:{start:ex.s.start_date??ex.s.start_instant,end:ex.s.end_date??ex.s.end_instant,title:ex.title,description:ex.description,location:ex.location}});
      exceptions++;
    }
    const present=currentUids.has(uid);
    const end=DateTime.fromISO(master.s.end_instant??master.s.end_date,{zone});
    // Archive-only future singles or recurring series require review, never
    // infer cancellation or automatically resurrect a potentially stale listing.
    master.publication=!masters[0].ambiguousHost&&(present||(!master.s.rrule&&!master.s.rdates.length&&end<=cutoff))?'published':'pending';
    master.present=present;
    if(master.location&&!venues.has(master.venue))venues.set(master.venue,{slug:master.venue,name:master.location});
    // Exercise the same time/recurrence engine on each record before output.
    const t=master.s.start_instant??master.s.start_date+'T00:00:00Z';
    const a=DateTime.fromISO(t).minus({days:1});const b=a.plus({days:90});
    expandSeries({...master.s,slug:master.slug,title:master.title,host:{slug:master.host},event_status:master.status,exceptions:master.exceptions.map(x=>({recurrence_value:x.value,recurrence_value_type:x.basis,recurrence_tzid:x.tzid,status:x.status,...x.fields}))},calendarRange(iso(a),iso(b)));
    events.push(master);
  }
  return {profiles,venues:[...venues.values()],events,summary:{organizations:profiles.length,icons:profiles.filter(p=>p.iconUrl).length,links:profiles.reduce((n,p)=>n+p.links.length,0),events:events.length,exceptions,currentEvents:events.filter(e=>e.present).length,currentComponents:current.size,published:events.filter(e=>e.publication==='published').length,pending:events.filter(e=>e.publication==='pending').length,historySnapshots:chronologicalSnapshots.length,venues:venues.size}};
}
export function importSql(plan){
  const payload=JSON.stringify(plan);if(payload.includes('$hkc_payload$')||payload.includes('$hkc_import$'))throw Error('Unsafe SQL delimiter');
  // Single transaction/statement so a failed editor submission cannot leave
  // partial imports. Guard against every unexpected existing real record.
  return `DO $hkc_import$
DECLARE data jsonb := $hkc_payload$${payload}$hkc_payload$::jsonb;
 c uuid; o uuid; ev uuid; v uuid; p jsonb; l jsonb; x jsonb; s jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(738215430);
 SELECT id INTO STRICT c FROM hkc.communities WHERE slug='houston' AND timezone='America/Chicago';
 IF (SELECT count(*) FROM hkc.communities)<>1 OR
 (SELECT string_agg(version,',' ORDER BY version) FROM hkc_migrations.applied)<>'0001,0002,0003,0004' OR
 EXISTS(SELECT 1 FROM hkc.sources) OR
 EXISTS(SELECT 1 FROM hkc.events WHERE ical_uid NOT LIKE 'demo-%@hkc.invalid') OR
 EXISTS(SELECT 1 FROM hkc.organizations WHERE slug NOT IN ('demo-social','demo-education')) OR
 EXISTS(SELECT 1 FROM hkc.venues WHERE slug<>'demo-venue')
 THEN RAISE EXCEPTION 'Import requires verified fresh HKC development catalog'; END IF;
 -- Retain recoverable demo fixtures internally but hide from the real preview.
 UPDATE hkc.events SET publication_state='archived' WHERE ical_uid LIKE 'demo-%@hkc.invalid';
 UPDATE hkc.organizations SET archived_at=now() WHERE slug IN ('demo-social','demo-education');
 UPDATE hkc.venues SET archived_at=now() WHERE slug='demo-venue';
 UPDATE hkc.categories SET archived_at=now() WHERE slug IN ('demo-social','demo-education');
 UPDATE hkc.interests SET archived_at=now() WHERE slug='demo-games';
 FOR p IN SELECT * FROM jsonb_array_elements(data->'profiles') LOOP
   INSERT INTO hkc.organizations(community_id,slug,name,description,color,icon_url)
   VALUES(c,p->>'slug',p->>'name',p->>'description',p->>'color',p->>'iconUrl') RETURNING id INTO o;
   FOR l IN SELECT * FROM jsonb_array_elements(p->'links') LOOP
     INSERT INTO hkc.organization_links(community_id,organization_id,label,url,sort_order)
     VALUES(c,o,l->>'label',l->>'url',(l->>'sortOrder')::integer);
   END LOOP;
 END LOOP;
 FOR p IN SELECT * FROM jsonb_array_elements(data->'venues') LOOP
   INSERT INTO hkc.venues(community_id,slug,name,kind) VALUES(c,p->>'slug',p->>'name','unknown');
 END LOOP;
 FOR p IN SELECT * FROM jsonb_array_elements(data->'events') LOOP
   SELECT id INTO STRICT o FROM hkc.organizations WHERE community_id=c AND slug=p->>'host';
   SELECT id INTO v FROM hkc.venues WHERE community_id=c AND slug=p->>'venue';
   INSERT INTO hkc.events(community_id,primary_host_id,venue_id,slug,ical_uid,title,description,location_text,original_url,event_status,publication_state,revision,revision_at)
   VALUES(c,o,v,p->>'slug',p->>'uid',p->>'title',p->>'description',p->>'location',p->>'originalUrl',p->>'status',p->>'publication',(p->>'revision')::int,coalesce((p->>'revisionAt')::timestamptz,now())) RETURNING id INTO ev;
   s:=p->'s';
   INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_date,end_date,start_instant,end_instant,local_start,local_end,timezone_id,rrule,rdates,exdates)
   VALUES(c,ev,s->>'time_basis',(s->>'start_date')::date,(s->>'end_date')::date,(s->>'start_instant')::timestamptz,(s->>'end_instant')::timestamptz,(s->>'local_start')::timestamp,(s->>'local_end')::timestamp,s->>'timezone_id',s->>'rrule',s->'rdates',s->'exdates');
   FOR x IN SELECT * FROM jsonb_array_elements(p->'exceptions') LOOP
     INSERT INTO hkc.event_occurrence_exceptions(community_id,event_id,recurrence_identity,recurrence_value,recurrence_value_type,recurrence_tzid,occurrence_status,replacement_fields)
     VALUES(c,ev,x->>'identity',x->>'value',x->>'basis',x->>'tzid',x->>'status',x->'fields');
   END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM hkc.public_organizations)<>(data->'summary'->>'organizations')::int OR
 (SELECT count(*) FROM hkc.public_calendar_events)<>(data->'summary'->>'published')::int
 THEN RAISE EXCEPTION 'Import verification failed'; END IF;
END $hkc_import$;`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [sourcesPath,currentPath,historyDirectory,asOf,outFile]=process.argv.slice(2);
  try{
    const profiles=prepareLegacyOrganizations(JSON.parse(await readFile(sourcesPath,'utf8')));
    const names=(await readdir(historyDirectory)).filter(n=>/^combined_\d{8}_\d{6}\.ics$/.test(n)).sort();
    const current=await readFile(currentPath,'utf8');
    const history=await Promise.all(names.map(async n=>parseSnapshot(await readFile(join(historyDirectory,n),'utf8'))));
    const plan=prepareCatalog(profiles,parseSnapshot(current),history,asOf);
    const sql=importSql(plan);
    // Use a new private file only; never commit data or SQL containing it.
    await writeFile(outFile,sql,{mode:0o600,flag:'wx'});
    console.log(JSON.stringify({...plan.summary,feedSha256:hash(current),importSha256:hash(sql)},null,2));
  }catch(e){console.error('Import preparation stopped:',e.message);process.exitCode=1;}
}
