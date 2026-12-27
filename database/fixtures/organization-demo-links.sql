-- Development-only additions to the existing fictional catalog.
BEGIN;
DO $demo$
DECLARE c uuid; h uuid;
BEGIN
  SELECT id INTO STRICT c FROM hkc.communities WHERE slug='houston';
  SELECT id INTO STRICT h FROM hkc.organizations WHERE community_id=c AND slug='demo-social' AND name='Sample Social Club';
  IF EXISTS (SELECT 1 FROM hkc.organization_links WHERE organization_id=h) THEN RAISE EXCEPTION 'Demo links already loaded'; END IF;
  INSERT INTO hkc.organization_links(community_id,organization_id,label,url,sort_order)
  VALUES(c,h,'Example website','https://example.com/',0),(c,h,'Example social profile','https://example.org/',1);
  SELECT id INTO STRICT h FROM hkc.organizations WHERE community_id=c AND slug='demo-education' AND name='Sample Education Collective';
  INSERT INTO hkc.organization_links(community_id,organization_id,label,url,sort_order) VALUES(c,h,'Example website','https://example.net/',0);
END
$demo$;
COMMIT;
