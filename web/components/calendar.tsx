'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import luxonPlugin from '@fullcalendar/luxon3';
import type { DatesSetArg, EventClickArg, EventInput } from '@fullcalendar/core';
import { DateTime } from 'luxon';

type Option={slug:string;name:string};
type Profile=Option & {description:string;color:string|null;verified:boolean;iconUrl:string|null;links:{label:string;url:string}[]};
function OrgIcon({profile,name}:{profile?:Profile;name:string}) {
  const [failed,setFailed]=useState(false);
  return <span className="org-icon" aria-hidden="true">{profile?.iconUrl&&!failed?<img src={profile.iconUrl} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()}</span>;
}
type Details={
  slug:string;title:string;description:string;host:Option & {color?:string;verified?:boolean};cohosts:Option[];
  categories:Option[];interests:Option[];venue:(Option & {address?:string})|null;location:string|null;
  status:string;originalUrl:string|null;registrationUrl:string|null;ageRestriction:string|null;admission:string;price:string|null;currency:string|null;recurring:boolean;
};
type Selection={details:Details;startStr:string;endStr:string;allDay:boolean};
type Filters={search:string;organization:string;category:string;interest:string;venue:string};
const blank:Filters={search:'',organization:'',category:'',interest:'',venue:''};
const zone='America/Chicago';
const views=[{value:'timeGridWeek',name:'Week'},{value:'timeGridDay',name:'Day'},{value:'dayGridMonth',name:'Month'},{value:'listUpcoming',name:'Upcoming'}];
const unique=(o:Option[])=>Array.from(new Map(o.map(x=>[x.slug,x])).values()).sort((a,b)=>a.name.localeCompare(b.name));
const props=(event:EventInput)=>event.extendedProps as Details;
function datesText(s:Selection) {
  const format=(v:string)=>DateTime.fromISO(v,{zone});
  const start=format(s.startStr);
  if(s.allDay) {
    const end=s.endStr?format(s.endStr).minus({days:1}):start;
    return start.toFormat('cccc, LLLL d')+(end.toISODate()!==start.toISODate()?' – '+end.toFormat('cccc, LLLL d'):'')+' · All day';
  }
  const end=s.endStr?format(s.endStr):null;
  return start.toFormat('cccc, LLLL d · h:mm a')+(end?' – '+(end.toISODate()===start.toISODate()?end.toFormat('h:mm a'):end.toFormat('LLL d, h:mm a')):'')+' CT';
}
function SelectFilter({label,value,options,onChange}:{label:string;value:string;options:Option[];onChange:(value:string)=>void}) {
  return <label className="filter-field"><span>{label}</span>
    <select value={value} onChange={e=>onChange(e.target.value)}>
      <option value="">All {label.toLowerCase()}</option>
      {value&&!options.some(o=>o.slug===value)&&<option value={value}>Selected ({value})</option>}
      {options.map(o=><option key={o.slug} value={o.slug}>{o.name}</option>)}
    </select>
  </label>;
}

export default function Calendar() {
  const calendar=useRef<FullCalendar>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const lastFocus=useRef<HTMLElement|null>(null);
  const [range,setRange]=useState<{start:string;end:string}|null>(null);
  const [events,setEvents]=useState<EventInput[]>([]);
  const [filters,setFilters]=useState<Filters>(blank);
  const [title,setTitle]=useState('');
  const [view,setView]=useState('timeGridWeek');
  const [date,setDate]=useState('');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [omitted,setOmitted]=useState(0);
  const [retry,setRetry]=useState(0);
  const [selected,setSelected]=useState<Selection|null>(null);
  const [selectedOrg,setSelectedOrg]=useState<Option|null>(null);
  const [profiles,setProfiles]=useState<Profile[]>([]);
  const [orgError,setOrgError]=useState('');
  const [orgLoading,setOrgLoading]=useState(true);
  const [orgSearch,setOrgSearch]=useState('');
  const [orgRetry,setOrgRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setOrgLoading(true);setOrgError('');
    fetch('/api/organizations',{signal:controller.signal,cache:'no-store'})
      .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Directory unavailable');return body;})
      .then(body=>{if(!controller.signal.aborted)setProfiles(body.organizations);})
      .catch(e=>{if(!controller.signal.aborted)setOrgError(e instanceof Error?e.message:'Directory unavailable');})
      .finally(()=>{if(!controller.signal.aborted)setOrgLoading(false);});
    return()=>controller.abort();
  },[orgRetry]);
  const profileBySlug=useMemo(()=>new Map(profiles.map(o=>[o.slug,o])),[profiles]);
  const currentOrg=selectedOrg?profileBySlug.get(selectedOrg.slug):undefined;
  const scrollHour=Math.max(0,DateTime.now().setZone(zone).hour-1);
  const scrollTime=String(scrollHour).padStart(2,'0')+':00:00';
  const patch=<K extends keyof Filters>(key:K,value:Filters[K])=>setFilters(old=>({...old,[key]:value}));
  const datesSet=(arg:DatesSetArg)=>{
    setRange(old=>old?.start===arg.startStr&&old.end===arg.endStr?old:{start:arg.startStr,end:arg.endStr});
    setTitle(arg.view.title);setView(arg.view.type);
    const current=arg.view.calendar.getDate();
    if(current)setDate(DateTime.fromJSDate(current,{zone}).toISODate()??'');
    if(arg.view.type.startsWith('timeGrid')) {
      // Wait until the new view's scrollable grid is mounted.
      requestAnimationFrame(()=>arg.view.calendar.scrollToTime(scrollTime));
    }
  };
  useEffect(()=>{
    if(!range)return;
    const controller=new AbortController();
    async function load(){
      setLoading(true);setError('');setOmitted(0);
      try{
        const url='/api/events?'+new URLSearchParams({start:range!.start,end:range!.end});
        const response=await fetch(url,{signal:controller.signal,cache:'no-store'});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Calendar unavailable.');
        if(controller.signal.aborted)return;
        setEvents(data.events);setOmitted(data.omitted);
      }catch(e){
        if(!controller.signal.aborted){setEvents([]);setError(e instanceof Error?e.message:'Calendar unavailable.');}
      }finally{if(!controller.signal.aborted)setLoading(false);}
    }
    load();
    return()=>controller.abort();
  },[range,retry]);
  const facets=useMemo(()=>({
    organizations:unique([...profiles,...events.flatMap(e=>[props(e).host,...props(e).cohosts])]),
    categories:unique(events.flatMap(e=>props(e).categories)),
    interests:unique(events.flatMap(e=>props(e).interests)),
    venues:unique(events.flatMap(e=>props(e).venue?[props(e).venue!]:[]))
  }),[events,profiles]);
  const filtered=useMemo(()=>{
    const search=filters.search.trim().toLowerCase();
    return events.filter(e=>{
      const p=props(e);
      const matches=(options:Option[],filter:string)=>!filter||options.some(o=>o.slug===filter);
      const haystack=[p.title,p.description,p.host.name,...p.cohosts.map(o=>o.name),p.venue?.name,p.location,...p.categories.map(c=>c.name),...p.interests.map(i=>i.name)].filter(Boolean).join(' ').toLowerCase();
      return (!search||haystack.includes(search))&&matches([p.host,...p.cohosts],filters.organization)&&matches(p.categories,filters.category)&&matches(p.interests,filters.interest)&&(!filters.venue||p.venue?.slug===filters.venue);
    });
  },[events,filters]);
  const onEventClick=(arg:EventClickArg)=>{
    arg.jsEvent.preventDefault();lastFocus.current=document.activeElement as HTMLElement;
    setSelected({details:arg.event.extendedProps as Details,startStr:arg.event.startStr,endStr:arg.event.endStr,allDay:arg.event.allDay});
  };
  useEffect(()=>{
    if(selected||selectedOrg) {
      if(!dialog.current?.open)dialog.current?.showModal();
      dialog.current?.querySelector<HTMLButtonElement>('[data-dialog-close]')?.focus();
    }
  },[selected,selectedOrg]);
  function close(){dialog.current?.close();setSelected(null);setSelectedOrg(null);lastFocus.current?.focus();}
  function openOrg(org:Option,fromEvent=false){
    if(!fromEvent)lastFocus.current=document.activeElement as HTMLElement;
    setSelected(null);setSelectedOrg(org);
  }
  function hostPill(org:Option, color?:string) {
    const profile=profileBySlug.get(org.slug);
    const tint=profile?.color||color||'#d4f36b';
    return <button type="button" className="host-pill" style={{borderColor:tint,boxShadow:'0 0 14px '+tint+'35'}} onClick={()=>openOrg(org,true)} aria-label={'View organization: '+org.name}>
      <OrgIcon key={profile?.iconUrl||org.slug} profile={profile} name={org.name}/><span>{org.name}</span><span aria-hidden="true">↗</span>
    </button>;
  }
  const p=selected?.details;
  return <section id="calendar-start" className="calendar-section" aria-label="Houston event calendar">
    <div className="filter-bar">
      <label className="filter-field filter-search"><span>Search events</span><input type="search" value={filters.search} onChange={e=>patch('search',e.target.value)} placeholder="Event, organization, or venue"/></label>
      <SelectFilter label="Organizations" options={facets.organizations} value={filters.organization} onChange={v=>patch('organization',v)}/>
      <SelectFilter label="Categories" options={facets.categories} value={filters.category} onChange={v=>patch('category',v)}/>
      <SelectFilter label="Interests" options={facets.interests} value={filters.interest} onChange={v=>patch('interest',v)}/>
      <SelectFilter label="Venues" options={facets.venues} value={filters.venue} onChange={v=>patch('venue',v)}/>
      <button type="button" className="control clear" onClick={()=>setFilters(blank)}>Clear filters</button>
    </div>
    <div className="calendar-panel">
      <div className="calendar-toolbar">
        <div className="calendar-nav">
          <button className="control arrow" type="button" aria-label="Previous period" onClick={()=>calendar.current?.getApi().prev()}>‹</button>
          <button className="control arrow" type="button" aria-label="Next period" onClick={()=>calendar.current?.getApi().next()}>›</button>
          <button className="control" type="button" onClick={()=>calendar.current?.getApi().today()}>Today</button>
        </div>
        <h2 className="period-title">{title||'Calendar'}</h2>
        <div className="calendar-views" role="group" aria-label="Calendar view">
          {views.map(v=><button type="button" key={v.value} className="control" aria-pressed={view===v.value} onClick={()=>calendar.current?.getApi().changeView(v.value,v.value==='listUpcoming'?new Date():undefined)}>{v.name}</button>)}
        </div>
      </div>
      <div className="calendar-meta">
        <div aria-live="polite" role="status">{loading?'Loading events…':error?<span className="error">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></span>:`${filtered.length} ${filtered.length===1?'event':'events'} · Central time`}{omitted>0&&<span className="error"> · {omitted} series need review</span>}</div>
        <label className="jump-date">Jump to <input type="date" value={date} onChange={e=>{if(e.target.value)calendar.current?.getApi().gotoDate(e.target.value);}}/></label>
      </div>
      {!loading&&!error&&filtered.length===0&&<p className="empty">No events match this date range and filters.</p>}
      <FullCalendar ref={calendar} plugins={[dayGridPlugin,timeGridPlugin,listPlugin,luxonPlugin]}
        initialView="timeGridWeek" timeZone={zone} headerToolbar={false}
        firstDay={0} height={view.startsWith('timeGrid')?610:'auto'} nowIndicator slotMinTime="00:00:00" slotMaxTime="24:00:00"
        scrollTime={scrollTime} scrollTimeReset={true} eventTimeFormat={{hour:'numeric',minute:'2-digit',meridiem:'short'}}
        events={filtered} datesSet={datesSet} eventClick={onEventClick} dayMaxEvents={3}
        eventDisplay="block" allDaySlot eventInteractive={true} stickyHeaderDates
        views={{listUpcoming:{type:'list',duration:{days:30},dateAlignment:'day',noEventsContent:'No upcoming events in this period.'}}}
      />
    </div>
    <dialog ref={dialog} className="event-dialog" aria-labelledby={selectedOrg?"org-title":"event-title"} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current)close();}}>
      {p&&selected&&<div className="event-content">
        <div className="event-upper"><span className="chip">{p.status==='cancelled'?'Cancelled':p.recurring?'Recurring event':'Event'}</span><button type="button" aria-label="Close event details" data-dialog-close onClick={close} className="control">✕</button></div>
        <h2 id="event-title">{p.title}</h2><p className="event-time">{datesText(selected)}</p>
        <div className="host-block"><span className="muted">Host organization</span>{hostPill(p.host,p.host.color)}{p.host.verified&&<span className="muted">Verified organization</span>}</div>
        {p.cohosts.length>0&&<div className="host-block"><span className="muted">Co-hosts</span><div className="event-tags">{p.cohosts.map(h=><span key={h.slug}>{hostPill(h)}</span>)}</div></div>}
        {(p.venue||p.location)&&<p><strong>{p.venue?.name||p.location}</strong>{p.venue?.address&&<span className="block muted">{p.venue.address}</span>}</p>}
        {p.description&&<p className="event-description">{p.description}</p>}
        <div className="event-tags">{[...p.categories,...p.interests].map((o,i)=><span className="chip" key={o.slug+'-'+i}>{o.name}</span>)}</div>
        {p.admission!=='unknown'&&<p>Admission: {p.admission.replace('_',' ')} {p.price&&p.currency?`${p.currency} ${p.price}`:''}</p>}
        {p.ageRestriction&&<p>Age restriction: {p.ageRestriction}</p>}
        <div className="event-actions">{p.originalUrl&&<a className="secondary" href={p.originalUrl} target="_blank" rel="noreferrer">Original listing ↗</a>}{p.registrationUrl&&<a className="primary" href={p.registrationUrl} target="_blank" rel="noreferrer">Register ↗</a>}</div>
      </div>}
      {selectedOrg&&<div className="event-content org-content">
        <div className="event-upper"><span className="chip">Organization</span><button type="button" aria-label="Close organization details" data-dialog-close onClick={close} className="control">✕</button></div>
        <div className="org-heading"><OrgIcon key={currentOrg?.iconUrl||selectedOrg.slug} profile={currentOrg} name={selectedOrg.name}/><div><h2 id="org-title">{selectedOrg.name}</h2>{currentOrg?.verified&&<span className="muted">Verified organization</span>}</div></div>
        {currentOrg?.description&&<p className="event-description">{currentOrg.description}</p>}
        {orgLoading?<p className="muted">Loading organization details…</p>:!currentOrg?<p className="muted">Organization details are not available yet.</p>:currentOrg.links.length===0?<p className="muted">No website or social links listed.</p>:<div className="linktree">{currentOrg.links.map((link,i)=><a href={link.url} key={link.url+'-'+i} target="_blank" rel="noopener noreferrer"><span><strong>{link.label}</strong><small>{new URL(link.url).hostname}</small></span><span aria-hidden="true">↗</span></a>)}</div>}
        {orgError&&<button type="button" className="control" onClick={()=>setOrgRetry(n=>n+1)}>Retry organization directory</button>}
        <button type="button" className="control org-filter" onClick={()=>{patch('organization',selectedOrg.slug);close();document.getElementById('calendar-start')?.scrollIntoView({behavior:'smooth'});}}>View this organization's events</button>
      </div>}
    </dialog>
    <section id="organizations" className="org-directory" aria-labelledby="org-directory-title">
      <div className="directory-heading"><div><h2 id="org-directory-title">Organizations</h2><p className="muted">Explore the groups and hosts in this calendar.</p></div><label className="filter-field"><span>Search organizations</span><input type="search" value={orgSearch} onChange={e=>setOrgSearch(e.target.value)} placeholder="Organization name"/></label></div>
      {orgLoading?<p className="muted">Loading organization directory…</p>:orgError?<p role="status" className="error">{orgError} <button className="control" onClick={()=>setOrgRetry(n=>n+1)}>Retry</button></p>:<div className="org-cards">{profiles.filter(o=>(o.name+' '+o.description).toLowerCase().includes(orgSearch.trim().toLowerCase())).map(o=><button type="button" key={o.slug} className="org-card" onClick={()=>openOrg(o)} style={{borderTopColor:o.color||'#d4f36b'}}><OrgIcon key={o.iconUrl||o.slug} profile={o} name={o.name}/><span><strong>{o.name}</strong><small>{o.description||'View organization details'}</small></span><span aria-hidden="true">↗</span></button>)}</div>}
      {!orgLoading&&!orgError&&profiles.filter(o=>(o.name+' '+o.description).toLowerCase().includes(orgSearch.trim().toLowerCase())).length===0&&<p className="muted">No organizations match your search.</p>}
    </section>
  </section>;
}
