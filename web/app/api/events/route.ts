import { neon } from '@neondatabase/serverless';
import { catalogConnection } from '../../../lib/catalog-config.mjs';
import { calendarRange, expandCalendar } from '../../../lib/calendar.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'no-store'};

export async function GET(request: Request) {
  let range;
  try {
    const params=new URL(request.url).searchParams;
    range=calendarRange(params.get('start'),params.get('end'));
  } catch {
    return Response.json({error:'Select a valid date range of no more than 93 days.'},{status:400,headers});
  }
  const url=catalogConnection(process.env);
  if(!url) return Response.json({error:'Calendar database is not configured.'},{status:503,headers});
  try {
    const sql=neon(url,{fetchOptions:{signal:AbortSignal.timeout(8000)}});
    const rows=await sql.query(
      `SELECT * FROM hkc.public_calendar_events
       WHERE community_slug=$1 AND (
         rrule IS NOT NULL OR jsonb_array_length(rdates)>0 OR jsonb_array_length(exceptions)>0
         OR (time_basis='date' AND start_date<$2 AND end_date>$3)
         OR (time_basis<>'date' AND start_instant<$4 AND end_instant>=$5))
       ORDER BY slug LIMIT 2501`,
      ['houston',range.endDate,range.startDate,range.endInstant,range.startInstant]);
    if(rows.length>2500) return Response.json({error:'Too many event series for this calendar range.'},{status:503,headers});
    return Response.json(expandCalendar(rows,range),{headers});
  } catch {
    return Response.json({error:'Calendar data is temporarily unavailable.'},{status:503,headers});
  }
}
