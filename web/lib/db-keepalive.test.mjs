import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEPALIVE_SQL, checkDatabase, keepaliveResponse } from './db-keepalive.ts';

const fakeUrl = 'postgresql://user:fake-password@db.example.invalid:5432/postgres';

test('reads one row of an app table, not just select 1', () => {
  assert.match(KEEPALIVE_SQL, /from public\.organizations/i);
  assert.match(KEEPALIVE_SQL, /limit 1/i);
});

test('returns ok when the query succeeds and passes the url and sql', async () => {
  const calls = [];
  const result = await checkDatabase({
    databaseUrl: fakeUrl,
    timeoutMs: 1_000,
    runQuery: async (url, sql) => {
      calls.push({ url, sql });
    },
  });
  assert.equal(result, 'ok');
  assert.deepEqual(calls, [{ url: fakeUrl, sql: KEEPALIVE_SQL }]);
});

test('returns missing-config without querying when there is no url', async () => {
  let called = false;
  const result = await checkDatabase({
    databaseUrl: '',
    timeoutMs: 1_000,
    runQuery: async () => {
      called = true;
    },
  });
  assert.equal(result, 'missing-config');
  assert.equal(called, false);
});

test('returns error when the query throws', async () => {
  const result = await checkDatabase({
    databaseUrl: fakeUrl,
    timeoutMs: 1_000,
    runQuery: async () => {
      throw new Error('password authentication failed for user "fake"');
    },
  });
  assert.equal(result, 'error');
});

test('returns timeout when the query hangs longer than the limit', async () => {
  const started = Date.now();
  const result = await checkDatabase({
    databaseUrl: fakeUrl,
    timeoutMs: 50,
    runQuery: () => new Promise(() => {}),
  });
  assert.equal(result, 'timeout');
  assert.ok(Date.now() - started < 1_000);
});

test('a late rejection after the timeout does not escape', async () => {
  const result = await checkDatabase({
    databaseUrl: fakeUrl,
    timeoutMs: 20,
    runQuery: () => new Promise((_, reject) => setTimeout(() => reject(new Error('late')), 60)),
  });
  assert.equal(result, 'timeout');
  await new Promise((resolve) => setTimeout(resolve, 100));
});

test('ok response is 200, uncached and carries no data', async () => {
  const response = keepaliveResponse('ok');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

for (const result of ['missing-config', 'error', 'timeout']) {
  test(`${result} response is 503, uncached and hides the reason`, async () => {
    const response = keepaliveResponse(result);
    assert.equal(response.status, 503);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  });
}
