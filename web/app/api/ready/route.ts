import { checkCatalogReady } from '../../../lib/catalog';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const ready=await checkCatalogReady();
  return Response.json({status:ready?'ready':'not-ready'}, {
    status:ready?200:503,
    headers:{'Cache-Control':'no-store'}
  });
}
