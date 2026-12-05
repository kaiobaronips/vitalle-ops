import { Client } from 'pg';
import { checkDatabase, keepaliveResponse } from '@/lib/db-keepalive';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const timeoutMs = 8_000;

async function runQuery(connectionString: string, sql: string) {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 5_000,
    query_timeout: 5_000,
    statement_timeout: 5_000,
  });
  try {
    await client.connect();
    await client.query(sql);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function GET() {
  const result = await checkDatabase({
    databaseUrl: process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || '',
    timeoutMs,
    runQuery,
  });
  if (result !== 'ok') console.error(`[db-keepalive] database check failed: ${result}`);
  return keepaliveResponse(result);
}
