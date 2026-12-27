import { neon } from '@neondatabase/serverless';
import { catalogConnection } from '../../../lib/catalog-config.mjs';
import { safePublicUrl } from '../../../lib/public-links.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'no-store'};
export async function GET() {
  const url=catalogConnection(process.env);
  if(!url)return Response.json({error:'Organization directory is not configured.'},{status:503,headers});
  try {
    const sql=neon(url,{fetchOptions:{signal:AbortSignal.timeout(8000)}});
    const rows=await sql.query('SELECT slug,name,description,color,icon_url,verified,links FROM hkc.public_organizations WHERE community_slug=$1 ORDER BY name LIMIT 1001',['houston']);
    if(rows.length>1000)return Response.json({error:'Organization directory exceeds the current limit.'},{status:503,headers});
    return Response.json({organizations:rows.map(o=>({
      slug:o.slug,name:o.name,description:o.description,color:o.color,verified:o.verified,
      iconUrl:safePublicUrl(o.icon_url,true),
      links:Array.isArray(o.links)?o.links.flatMap((l:{label:unknown;url:unknown})=>{
        const safe=safePublicUrl(l.url);return safe&&typeof l.label==='string'?[{label:l.label,url:safe}]:[];
      }):[]
    }))},{headers});
  } catch {return Response.json({error:'Organization directory is temporarily unavailable.'},{status:503,headers});}
}
