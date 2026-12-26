-- Development ONLY. Clearly synthetic, no real organization/event names, sources, or personal information.
-- Reapplying is not permitted; first verify this is the isolated development database.
BEGIN;
DO $demo$
DECLARE
  c uuid; h1 uuid; h2 uuid; venue uuid; social uuid; education uuid; interest uuid; e uuid;
  d date := (now() AT TIME ZONE 'America/Chicago')::date;
  mon date := date_trunc('week',now() AT TIME ZONE 'America/Chicago')::date;
BEGIN
  SELECT id INTO STRICT c FROM hkc.communities WHERE slug='houston' AND timezone='America/Chicago';
  IF EXISTS (SELECT 1 FROM hkc.events) OR EXISTS (SELECT 1 FROM hkc.sources) THEN
    RAISE EXCEPTION 'Demo fixture requires empty event and source tables';
  END IF;
  INSERT INTO hkc.organizations(community_id,slug,name,color,description) VALUES(c,'demo-social','Sample Social Club','#D4F36B','Fictional organization for HKC development testing.') RETURNING id INTO h1;
  INSERT INTO hkc.organizations(community_id,slug,name,color,description) VALUES(c,'demo-education','Sample Education Collective','#C4A7F5','Fictional organization for HKC development testing.') RETURNING id INTO h2;
  INSERT INTO hkc.venues(community_id,slug,name,kind) VALUES(c,'demo-venue','Sample Community Space','physical') RETURNING id INTO venue;
  INSERT INTO hkc.categories(community_id,slug,name) VALUES(c,'demo-social','Social') RETURNING id INTO social;
  INSERT INTO hkc.categories(community_id,slug,name) VALUES(c,'demo-education','Education') RETURNING id INTO education;
  INSERT INTO hkc.interests(community_id,slug,name) VALUES(c,'demo-games','Games') RETURNING id INTO interest;
  
  INSERT INTO hkc.events(community_id,primary_host_id,venue_id,slug,ical_uid,title,description,publication_state,admission_kind)
  VALUES(c,h1,venue,'demo-weekly','demo-weekly@hkc.invalid','DEMO · Weekly game night','Synthetic recurring event. This event does not exist.', 'published','free') RETURNING id INTO e;
  INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,local_start,local_end,timezone_id,start_instant,end_instant,rrule)
  VALUES(c,e,'tzid',mon+INTERVAL '3 days 19 hours',mon+INTERVAL '3 days 21 hours','America/Chicago',
    (mon+INTERVAL '3 days 19 hours') AT TIME ZONE 'America/Chicago',(mon+INTERVAL '3 days 21 hours') AT TIME ZONE 'America/Chicago','FREQ=WEEKLY');
  INSERT INTO hkc.event_categories VALUES(c,e,social);
  INSERT INTO hkc.event_interests VALUES(c,e,interest);
  INSERT INTO hkc.event_occurrence_exceptions(community_id,event_id,recurrence_identity,recurrence_value,recurrence_value_type,recurrence_tzid,occurrence_status)
  VALUES(c,e,'TZID:America/Chicago:'||to_char(mon+INTERVAL '10 days 19 hours','YYYYMMDD"T"HH24MISS'),to_char(mon+INTERVAL '10 days 19 hours','YYYYMMDD"T"HH24MISS'),'tzid','America/Chicago','cancelled');

  INSERT INTO hkc.events(community_id,primary_host_id,venue_id,slug,ical_uid,title,description,publication_state,admission_kind)
  VALUES(c,h2,venue,'demo-workshop','demo-workshop@hkc.invalid','DEMO · Community workshop','Synthetic one-time workshop. This is not an actual event.','published','donation') RETURNING id INTO e;
  INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_instant,end_instant)
  VALUES(c,e,'utc',(d+INTERVAL '17 hours') AT TIME ZONE 'America/Chicago',(d+INTERVAL '19 hours') AT TIME ZONE 'America/Chicago');
  INSERT INTO hkc.event_categories VALUES(c,e,education);
  INSERT INTO hkc.event_cohosts VALUES(c,e,h1);

  INSERT INTO hkc.events(community_id,primary_host_id,venue_id,slug,ical_uid,title,description,publication_state,admission_kind)
  VALUES(c,h1,venue,'demo-social','demo-social@hkc.invalid','DEMO · Open social','Synthetic one-time gathering.','published','free') RETURNING id INTO e;
  INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_instant,end_instant)
  VALUES(c,e,'utc',(d+INTERVAL '20 hours') AT TIME ZONE 'America/Chicago',(d+INTERVAL '22 hours') AT TIME ZONE 'America/Chicago');
  INSERT INTO hkc.event_categories VALUES(c,e,social);
  
  INSERT INTO hkc.events(community_id,primary_host_id,slug,ical_uid,title,description,publication_state)
  VALUES(c,h2,'demo-weekend','demo-weekend@hkc.invalid','DEMO · All-day community weekend','Synthetic date-only multi-day event.','published') RETURNING id INTO e;
  INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_date,end_date) VALUES(c,e,'date',d,d+2);
  INSERT INTO hkc.event_categories VALUES(c,e,education);
  
  INSERT INTO hkc.events(community_id,primary_host_id,slug,ical_uid,title,publication_state)
  VALUES(c,h2,'demo-draft','demo-draft@hkc.invalid','PRIVATE DRAFT — must not appear','draft') RETURNING id INTO e;
  INSERT INTO hkc.event_schedules(community_id,event_id,time_basis,start_date,end_date) VALUES(c,e,'date',d,d+1);
END
$demo$;
COMMIT;
