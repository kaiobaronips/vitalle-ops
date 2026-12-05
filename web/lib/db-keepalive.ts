export const KEEPALIVE_SQL = 'select 1 from public.organizations limit 1';

export type KeepaliveResult = 'ok' | 'missing-config' | 'error' | 'timeout';

type CheckDatabaseOptions = {
  databaseUrl: string;
  timeoutMs: number;
  runQuery: (databaseUrl: string, sql: string) => Promise<unknown>;
};

export async function checkDatabase({ databaseUrl, timeoutMs, runQuery }: CheckDatabaseOptions): Promise<KeepaliveResult> {
  if (!databaseUrl) return 'missing-config';

  // The query promise never rejects, so a late failure after the timeout cannot become an unhandled rejection.
  const work = Promise.resolve()
    .then(() => runQuery(databaseUrl, KEEPALIVE_SQL))
    .then(
      (): KeepaliveResult => 'ok',
      (): KeepaliveResult => 'error',
    );

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<KeepaliveResult>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });

  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function keepaliveResponse(result: KeepaliveResult) {
  const ok = result === 'ok';
  return Response.json(
    { status: ok ? 'ok' : 'unavailable' },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
