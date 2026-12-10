import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient, LocallistaError, parseRetryAfter, parseRpcBody, USER_AGENT } from '../src/client.js';
import { VERSION } from '../src/version.js';
import { fakeFetch, FOUND } from './helpers.js';

test('markets() reads the REST endpoint with the user agent', async () => {
  const { fetch, calls } = fakeFetch();
  const markets = await createClient({ fetch }).markets();
  assert.deepEqual(markets.map((m) => m.code), ['ams', 'lis', 'sin']);
  assert.equal(calls[0]?.url, 'https://www.locallista.com/api/public/v1/markets');
  assert.equal(calls[0]?.headers['user-agent'], USER_AGENT);
  assert.match(USER_AGENT, /^locallista-cli\/\d+\.\d+\.\d+ \(\+https:\/\/www\.locallista\.com\/en\/agents\)$/);
});

test('MCP flow: initialize, initialized, then tools/call, carrying the session id', async () => {
  const { fetch, calls } = fakeFetch({ tools: { search_businesses: FOUND }, sessionId: 'sess-1' });
  const client = createClient({ fetch });
  await client.searchBusinesses({ need: 'plumber', market: 'lis' });
  await client.searchBusinesses({ need: 'plumber again', market: 'lis' });
  assert.deepEqual(calls.map((c) => c.body.method), ['initialize', 'notifications/initialized', 'tools/call', 'tools/call']);
  assert.equal(calls[0]?.headers['mcp-session-id'], undefined);
  assert.equal(calls[1]?.headers['mcp-session-id'], 'sess-1');
  assert.equal(calls[2]?.headers['mcp-session-id'], 'sess-1');
  assert.equal(calls[2]?.headers.accept, 'application/json, text/event-stream');
  assert.equal(calls[2]?.headers['user-agent'], USER_AGENT);
  assert.equal(calls[2]?.body.params.name, 'search_businesses');
  assert.deepEqual(calls[2]?.body.params.arguments, { need: 'plumber', market: 'lis' });
});

test('works without a session id and with an SSE body', async () => {
  const { fetch, calls } = fakeFetch({ tools: { search_businesses: FOUND }, sse: true });
  const result = await createClient({ fetch }).searchBusinesses({ need: 'plumber', market: 'lis' });
  assert.equal(result.status, 'found');
  assert.equal(calls[2]?.headers['mcp-session-id'], undefined);
});

test('reads a text-only tool result', async () => {
  const { fetch } = fakeFetch({ tools: { search_businesses: FOUND }, mode: 'text' });
  const result = await createClient({ fetch }).searchBusinesses({ need: 'plumber', market: 'lis' });
  assert.equal(result.businesses?.[0]?.name, 'Justine');
});

test('business results carry only the allowed fields, and the contact hint is dropped', async () => {
  const { fetch } = fakeFetch({ tools: { search_businesses: FOUND } });
  const result = await createClient({ fetch }).searchBusinesses({ need: 'plumber', market: 'lis' });
  const business = result.businesses?.[0];
  assert.deepEqual(Object.keys(business ?? {}).sort(), ['areas', 'category', 'languages', 'name', 'quote', 'reviewCount', 'score', 'service', 'url']);
  assert.equal('next' in result, false);
  assert.doesNotMatch(JSON.stringify(result), /SHOULD-NEVER-APPEAR|SECRET HINT/);
});

test('searchContent sends the question as `query`', async () => {
  const { fetch, calls } = fakeFetch({ tools: { search_content: { status: 'no_results' } } });
  await createClient({ fetch }).searchContent({ question: 'cost of a plumber', market: 'lis' });
  assert.deepEqual(calls[2]?.body.params.arguments, { query: 'cost of a plumber', market: 'lis' });
  assert.equal(calls[2]?.body.params.name, 'search_content');
});

test('only the four public read tools are ever called', async () => {
  const { fetch, calls } = fakeFetch({ tools: { search_businesses: FOUND, list_jobs: { status: 'sectors' }, search_content: { status: 'no_results' } } });
  const client = createClient({ fetch });
  await client.searchBusinesses({ need: 'x', market: 'lis' });
  await client.listJobs({ market: 'lis' });
  await client.searchContent({ question: 'x', market: 'lis' });
  const names = calls.filter((c) => c.body?.method === 'tools/call').map((c) => c.body.params.name);
  assert.deepEqual(names, ['search_businesses', 'list_jobs', 'search_content']);
  assert.equal(calls.some((c) => c.headers.authorization !== undefined), false);
});

test('429 reports Retry-After once and does not retry', async () => {
  const { fetch, calls } = fakeFetch({ rateLimit: '42' });
  await assert.rejects(
    createClient({ fetch }).markets(),
    (error: unknown) => {
      assert.ok(error instanceof LocallistaError);
      assert.equal(error.status, 429);
      assert.equal(error.retryAfterSeconds, 42);
      assert.match(error.message, /42 seconds/);
      return true;
    },
  );
  assert.equal(calls.length, 1);
});

test('429 on the MCP endpoint stops at the first request', async () => {
  const { fetch, calls } = fakeFetch({ rateLimit: null });
  await assert.rejects(createClient({ fetch }).searchBusinesses({ need: 'x', market: 'lis' }), /Try again later/);
  assert.equal(calls.length, 1);
});

test('parseRetryAfter reads seconds and dates', () => {
  assert.equal(parseRetryAfter('30'), 30);
  assert.equal(parseRetryAfter(null), undefined);
  assert.equal(parseRetryAfter('nonsense'), undefined);
  const now = Date.parse('2026-12-09T10:00:00Z');
  assert.equal(parseRetryAfter('Wed, 09 Dec 2026 10:01:00 GMT', now), 60);
});

test('parseRpcBody picks the matching SSE message', () => {
  const body = 'event: message\ndata: {"jsonrpc":"2.0","method":"ping"}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"ok":true}}\n\n';
  assert.deepEqual(parseRpcBody(body, 'text/event-stream', 3).result, { ok: true });
});

test('network failure becomes a LocallistaError', async () => {
  const client = createClient({ fetch: async () => { throw new Error('offline'); } });
  await assert.rejects(client.markets(), /Could not reach Locallista: offline/);
});

test('the package version matches package.json', async () => {
  const { readFileSync } = await import('node:fs');
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, VERSION);
});
