import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '../src/client.js';
import { run } from '../src/run.js';
import { capture, CHOOSE, fakeFetch, FOUND } from './helpers.js';

async function cli(argv: string[], options: Parameters<typeof fakeFetch>[0] = {}) {
  const { fetch, calls } = fakeFetch({ tools: { search_businesses: FOUND, list_jobs: { status: 'sectors', market: { iso: 'lis', name: 'Lisbon' }, sectors: [{ name: 'Home services', slug: 'home-services', categories: 14 }] }, search_content: { status: 'found', results: [{ passage: 'Ask about call-out charges.', title: 'Plumbers in Lisbon', url: 'https://www.locallista.com/en/lis/plumbers', market: 'lis', language: 'en', section: 'FAQ' }] } }, ...options });
  const io = capture();
  const code = await run(argv, { client: createClient({ fetch }), stdout: io.stdout, stderr: io.stderr });
  return { code, out: io.out.join(''), err: io.err.join(''), calls };
}

const toolCalls = (calls: { body: any }[]) => calls.filter((c) => c.body?.method === 'tools/call').map((c) => c.body.params);

test('--version and --help', async () => {
  assert.match((await cli(['--version'])).out, /^\d+\.\d+\.\d+\n$/);
  const help = await cli(['--help']);
  assert.equal(help.code, 0);
  assert.match(help.out, /locallista search NEED/);
  assert.equal((await cli([])).code, 2);
});

test('markets prints the cities, and --json parses', async () => {
  const plain = await cli(['markets']);
  assert.equal(plain.code, 0);
  assert.match(plain.out, /lis\s+Lisbon/);
  const json = await cli(['markets', '--json']);
  assert.equal(JSON.parse(json.out).length, 3);
});

test('search plumber lisbon: the last word is the market', async () => {
  const r = await cli(['search', 'plumber', 'lisbon']);
  assert.equal(r.code, 0);
  assert.deepEqual(toolCalls(r.calls)[0].arguments, { need: 'plumber', market: 'lis' });
  assert.match(r.out, /1\. Justine/);
  assert.match(r.out, /score 9\.8, 12 reviews/);
  assert.match(r.out, /"Fixed the leak in one visit\."/);
  assert.match(r.out, /https:\/\/www\.locallista\.com\/en\/lis\/plumbers\/justine/);
});

test('search accepts a market code as the last word', async () => {
  const r = await cli(['search', 'my', 'tap', 'leaks', 'LIS']);
  assert.deepEqual(toolCalls(r.calls)[0].arguments, { need: 'my tap leaks', market: 'lis' });
});

test('search without a market is a usage error', async () => {
  const r = await cli(['search', 'plumber']);
  assert.equal(r.code, 2);
  assert.match(r.err, /--market/);
  assert.equal(toolCalls(r.calls).length, 0);
});

test('--market skips the markets request and passes the flags', async () => {
  const r = await cli(['search', 'plumber', '--market', 'lis', '--job', 'svc:plumbers/x', '--language=he']);
  assert.equal(r.code, 0);
  assert.equal(r.calls.some((c) => c.url.endsWith('/api/public/v1/markets')), false);
  assert.deepEqual(toolCalls(r.calls)[0].arguments, { need: 'plumber', market: 'lis', job: 'svc:plumbers/x', language: 'he' });
});

test('search output holds no id, no contact hint and no extra fields', async () => {
  const r = await cli(['search', 'plumber', 'lisbon']);
  assert.doesNotMatch(r.out, /internal-id|SHOULD-NEVER|SECRET HINT/);
  const json = await cli(['search', 'plumber', 'lisbon', '--json']);
  assert.doesNotMatch(json.out, /internal-id|SHOULD-NEVER|SECRET HINT/);
  const parsed = JSON.parse(json.out);
  assert.equal(parsed.status, 'found');
  assert.equal(parsed.next, undefined);
});

test('a choose answer lists the choices, hints --job and exits 0', async () => {
  const r = await cli(['search', 'tap', 'lisbon'], { tools: { search_businesses: CHOOSE } });
  assert.equal(r.code, 0);
  assert.match(r.out, /svc:plumbers\/faucet-repair-and-replacement/);
  assert.match(r.out, /Repeat the search with --job ID/);
});

test('empty answers exit 0, a failed read exits 1', async () => {
  assert.equal((await cli(['search', 'x', 'lisbon'], { tools: { search_businesses: { status: 'no_match' } } })).code, 0);
  const failed = await cli(['search', 'x', 'lisbon'], { tools: { search_businesses: { status: 'unavailable' } } });
  assert.equal(failed.code, 1);
  assert.match(failed.err, /not "no results"/);
  assert.equal((await cli(['search', 'x', 'lisbon'], { tools: { search_businesses: { status: 'unknown_job' } } })).code, 2);
});

test('jobs needs a market and prints the sectors', async () => {
  assert.equal((await cli(['jobs'])).code, 2);
  const r = await cli(['jobs', '--market', 'lis']);
  assert.equal(r.code, 0);
  assert.match(r.out, /home-services/);
  assert.deepEqual(toolCalls(r.calls)[0], { name: 'list_jobs', arguments: { market: 'lis' } });
});

test('guides sends the question and prints the passage with its URL', async () => {
  const r = await cli(['guides', 'what', 'does', 'a', 'plumber', 'cost', '--market', 'lis']);
  assert.equal(r.code, 0);
  assert.deepEqual(toolCalls(r.calls)[0], { name: 'search_content', arguments: { query: 'what does a plumber cost', market: 'lis' } });
  assert.match(r.out, /Ask about call-out charges\./);
  assert.equal((await cli(['guides', '--market', 'lis'])).code, 2);
});

test('rate limit is reported with the wait and exits 1', async () => {
  const r = await cli(['markets'], { rateLimit: '17' });
  assert.equal(r.code, 1);
  assert.match(r.err, /17 seconds/);
  assert.equal(r.calls.length, 1);
});

test('usage errors exit 2', async () => {
  assert.equal((await cli(['frobnicate'])).code, 2);
  assert.equal((await cli(['search', 'x', '--nope'])).code, 2);
  assert.equal((await cli(['search', 'x', '--market'])).code, 2);
});

test('control characters in third party text are dropped from the terminal', async () => {
  const dirty = { ...FOUND, businesses: [{ ...FOUND.businesses[0], name: 'Evil\u001b[31m Name' }] };
  const r = await cli(['search', 'x', 'lisbon'], { tools: { search_businesses: dirty } });
  assert.doesNotMatch(r.out, /\u001b/);
});
