import type { FetchLike } from '../src/client.js';

export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
}

export const MARKETS_BODY = {
  data: [
    { code: 'ams', name: 'Amsterdam', url: 'https://www.locallista.com/en/ams' },
    { code: 'lis', name: 'Lisbon', url: 'https://www.locallista.com/en/lis' },
    { code: 'sin', name: 'Singapore', url: 'https://www.locallista.com/en/sin' },
  ],
  next: null,
};

export const FOUND = {
  status: 'found',
  market: { iso: 'lis', name: 'Lisbon' },
  job: { id: 'svc:plumbers/faucet-repair-and-replacement', kind: 'service', label: 'Faucet repair and replacement', categorySlug: 'plumbers', categories: ['Plumbers'] },
  businesses: [
    {
      id: 'internal-id-1',
      name: 'Justine',
      service: 'Faucet repair and replacement',
      category: 'Plumbers',
      score: 9.8,
      reviewCount: 12,
      areas: ['Lisbon', 'Cascais'],
      languages: ['English', 'Portuguese'],
      quote: { text: 'Fixed the leak in one visit.', bold: ['leak'], source: 'review' },
      url: 'https://www.locallista.com/en/lis/plumbers/justine',
      phone: 'SHOULD-NEVER-APPEAR',
    },
  ],
  totalListed: 6,
  more: true,
  next: { signedIn: false, contact: 'SECRET HINT TEXT' },
};

export const CHOOSE = {
  status: 'choose',
  market: { iso: 'lis', name: 'Lisbon' },
  prompt: 'Please select the right service',
  choices: [
    { job: 'svc:plumbers/faucet-repair-and-replacement', label: 'Faucet repair and replacement', categories: ['Plumbers'], aliases: [] },
    { job: 'svc:waterproofing/leak-repair', label: 'Water leak repair', categories: ['Waterproofing'], aliases: [] },
  ],
};

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

export function toolResult(payload: unknown, mode: 'structured' | 'text' = 'structured'): unknown {
  return mode === 'structured'
    ? { structuredContent: payload, content: [{ type: 'text', text: JSON.stringify(payload) }] }
    : { content: [{ type: 'text', text: JSON.stringify(payload) }] };
}

export interface FakeOptions {
  /** Payload per tool name. */
  tools?: Record<string, unknown>;
  mode?: 'structured' | 'text';
  sse?: boolean;
  sessionId?: string;
  markets?: unknown;
  rateLimit?: string | null | false;
}

export function fakeFetch(options: FakeOptions = {}): { fetch: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  const f: FetchLike = async (url, init = {}) => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method: init.method ?? 'GET', headers, body });

    if (options.rateLimit !== undefined && options.rateLimit !== false) {
      return new Response('slow down', {
        status: 429,
        headers: options.rateLimit === null ? {} : { 'retry-after': options.rateLimit },
      });
    }
    if (url.endsWith('/api/public/v1/markets')) return json(options.markets ?? MARKETS_BODY);

    if (!url.endsWith('/mcp')) return new Response('nope', { status: 404 });
    const reply = (result: unknown): Response => {
      const message = { jsonrpc: '2.0', id: body.id, result };
      if (options.sse) {
        return new Response(`event: message\ndata: ${JSON.stringify(message)}\n\n`, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        });
      }
      return json(message);
    };
    if (body.method === 'initialize') {
      const res = reply({ protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'locallista', version: '1.1.0' } });
      if (options.sessionId) res.headers.set('mcp-session-id', options.sessionId);
      return res;
    }
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    if (body.method === 'tools/call') {
      const payload = options.tools?.[body.params.name];
      return reply(toolResult(payload ?? { status: 'error' }, options.mode));
    }
    return new Response('bad', { status: 400 });
  };
  return { fetch: f, calls };
}

export function capture(): { out: string[]; err: string[]; stdout: (t: string) => void; stderr: (t: string) => void } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, stdout: (t) => out.push(t), stderr: (t) => err.push(t) };
}
