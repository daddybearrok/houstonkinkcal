import { neon } from '@neondatabase/serverless';
import { catalogConnection, catalogReadySql } from './catalog-config.mjs';

export async function checkCatalogReady(): Promise<boolean> {
  const url=catalogConnection(process.env);
  if (!url) return false;
  try {
    const sql=neon(url, { fetchOptions: { signal: AbortSignal.timeout(5000) } });
    const [state]=await sql.query(catalogReadySql);
    return state?.ready === true;
  } catch {
    // Avoid credential, connection, and query details in logs or public responses.
    return false;
  }
}
