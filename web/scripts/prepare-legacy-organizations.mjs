import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { safePublicUrl } from '../lib/public-links.mjs';

// Strict allowlist; never include event_sources, collection URLs, or credentials.
export function prepareLegacyOrganizations(data){
  if(!Array.isArray(data))throw Error('Expected a legacy organization array');
  const slugs=new Set();
  return data.map(o=>{
    const name=typeof o.name==='string'?o.name.trim():'';
    const slug=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    if(!name||!slug||slugs.has(slug))throw Error('Missing or duplicate organization identity; review before importing');
    slugs.add(slug);
    if(o.icon&&!safePublicUrl(o.icon,true))throw Error('Invalid organization icon URL; review before importing');
    if(o.color&&!/^#[0-9a-f]{6}$/i.test(o.color))throw Error('Invalid organization color; review before importing');
    const links=(Array.isArray(o.links)?o.links:[]).map((l,sortOrder)=>{
      const url=safePublicUrl(l.url);
      if(!url||typeof l.label!=='string'||!l.label.trim())throw Error('Invalid public organization link; review before importing');
      return {label:l.label.trim(),url,sortOrder};
    });
    return {slug,name,description:typeof o.description==='string'?o.description:'',color:o.color||null,iconUrl:safePublicUrl(o.icon,true),links};
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const profiles=prepareLegacyOrganizations(JSON.parse(await readFile(process.argv[2],'utf8')));
    console.log(JSON.stringify({organizations:profiles.length,icons:profiles.filter(o=>o.iconUrl).length,links:profiles.reduce((n,o)=>n+o.links.length,0),status:'validated; no data imported'}));
  }catch{console.error('Legacy organization profile validation failed. Review the source privately.');process.exitCode=1;}
}
