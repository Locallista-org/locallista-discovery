import { VERSION } from './version.js';
import type {
  Business,
  ListJobsInput,
  ListJobsResult,
  Market,
  SearchBusinessesInput,
  SearchBusinessesResult,
  SearchContentInput,
  SearchContentResult,
} from './types.js';

/** The one place the host is written down. */
export const BASE_URL = 'https://www.locallista.com';

const MARKETS_PATH = '/api/public/v1/markets';
const MCP_PATH = '/mcp';
const MCP_PROTOCOL_VERSION = '2025-06-18';
const AGENTS_PAGE = 'https://www.locallista.com/en/agents';

export const USER_AGENT = `locallista-cli/${VERSION} (+${AGENTS_PAGE})`;

export class LocallistaError extends Error {
  /** HTTP status when the error came from a response. */
  readonly status?: number;
  /** Seconds to wait, from the Retry-After header of a 429 answer. */
  readonly retryAfterSeconds?: number;
  /** Machine readable code: "rate_limited", "http_error", "protocol_error", "tool_error", "network_error". */
  readonly code: string;

  constructor(
    message: string,
    options: { code: string; status?: number; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = 'LocallistaError';
    this.code = options.code;
    if (options.status !== undefined) this.status = options.status;
    if (options.retryAfterSeconds !== undefined) this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ClientOptions {
  /** Defaults to https://www.locallista.com. Meant for tests. */
  baseUrl?: string;
  /** Defaults to the global fetch (Node 18+). */
  fetch?: FetchLike;
}

export interface LocallistaClient {
  /** The cities Locallista covers (REST, no key). */
  markets(): Promise<Market[]>;
  /** Find professionals for a need, or get the job choices to pick from. */
  searchBusinesses(input: SearchBusinessesInput): Promise<SearchBusinessesResult>;
  /** Browse sectors, categories and jobs, one step at a time. */
  listJobs(input?: ListJobsInput): Promise<ListJobsResult>;
  /** Search Locallista's guides and prices. */
  searchContent(input: SearchContentInput): Promise<SearchContentResult>;
}

/** Seconds from a Retry-After header: a number of seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const when = Date.parse(trimmed);
  if (Number.isNaN(when)) return undefined;
  return Math.max(0, Math.ceil((when - now) / 1000));
}

/** Parse a JSON body or a text/event-stream body into the JSON-RPC message for `id`. */
export function parseRpcBody(body: string, contentType: string | null, id?: number): any {
  const isSse = (contentType ?? '').includes('text/event-stream') || /^\s*(event|data):/m.test(body);
  if (!isSse) return JSON.parse(body);
  const messages: any[] = [];
  for (const block of body.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data.trim()) continue;
    try {
      messages.push(JSON.parse(data));
    } catch {
      // ignore a block that is not JSON
    }
  }
  const match =
    messages.find((m) => id !== undefined && m && m.id === id && ('result' in m || 'error' in m)) ??
    messages.find((m) => m && ('result' in m || 'error' in m));
  if (!match) throw new LocallistaError('The server answer held no result.', { code: 'protocol_error' });
  return match;
}

function pickBusiness(raw: any): Business {
  const quote = raw?.quote;
  return {
    name: String(raw?.name ?? ''),
    service: raw?.service ?? null,
    category: raw?.category ?? null,
    score: typeof raw?.score === 'number' ? raw.score : null,
    reviewCount: typeof raw?.reviewCount === 'number' ? raw.reviewCount : 0,
    areas: Array.isArray(raw?.areas) ? raw.areas.map(String) : [],
    languages: Array.isArray(raw?.languages) ? raw.languages.map(String) : [],
    quote:
      quote && typeof quote.text === 'string'
        ? {
            text: quote.text,
            bold: Array.isArray(quote.bold) ? quote.bold.map(String) : [],
            source: quote.source === 'service' ? 'service' : 'review',
          }
        : null,
    url: String(raw?.url ?? ''),
  };
}

export function createClient(options: ClientOptions = {}): LocallistaClient {
  const baseUrl = (options.baseUrl ?? BASE_URL).replace(/\/+$/, '');
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));

  let sessionId: string | undefined;
  let ready: Promise<void> | undefined;
  let nextId = 1;

  async function send(url: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await doFetch(url, init);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new LocallistaError(`Could not reach Locallista: ${reason}`, { code: 'network_error' });
    }
    if (response.status === 429) {
      const retryAfterSeconds = parseRetryAfter(response.headers.get('retry-after'));
      const wait =
        retryAfterSeconds !== undefined
          ? `Try again in ${retryAfterSeconds} seconds.`
          : 'Try again later.';
      throw new LocallistaError(`Locallista says too many requests. ${wait}`, {
        code: 'rate_limited',
        status: 429,
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      });
    }
    if (!response.ok && response.status !== 202) {
      throw new LocallistaError(`Locallista answered HTTP ${response.status}.`, {
        code: 'http_error',
        status: response.status,
      });
    }
    return response;
  }

  function mcpHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
      'User-Agent': USER_AGENT,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    return headers;
  }

  async function rpc(method: string, params?: unknown): Promise<any> {
    const id = nextId++;
    const response = await send(`${baseUrl}${MCP_PATH}`, {
      method: 'POST',
      headers: mcpHeaders(),
      body: JSON.stringify({ jsonrpc: '2.0', id, method, ...(params !== undefined ? { params } : {}) }),
    });
    const text = await response.text();
    let message: any;
    try {
      message = parseRpcBody(text, response.headers.get('content-type'), id);
    } catch (cause) {
      if (cause instanceof LocallistaError) throw cause;
      throw new LocallistaError('The server answer was not valid JSON.', { code: 'protocol_error' });
    }
    if (message.error) {
      throw new LocallistaError(`Locallista error: ${message.error.message ?? 'unknown'}`, {
        code: 'protocol_error',
      });
    }
    return { message, response };
  }

  function ensureSession(): Promise<void> {
    if (!ready) {
      ready = (async () => {
        const { response } = await rpc('initialize', {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: 'locallista-cli', version: VERSION },
        });
        const id = response.headers.get('mcp-session-id');
        if (id) sessionId = id;
        await send(`${baseUrl}${MCP_PATH}`, {
          method: 'POST',
          headers: mcpHeaders(),
          body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
        });
      })();
      // A failed start is not retried by this client; the caller decides.
    }
    return ready;
  }

  async function callTool(name: string, args: Record<string, unknown>): Promise<any> {
    await ensureSession();
    const { message } = await rpc('tools/call', { name, arguments: args });
    const result = message.result;
    if (!result) throw new LocallistaError('The server answer held no result.', { code: 'protocol_error' });
    let payload = result.structuredContent;
    if (payload === undefined) {
      const first = Array.isArray(result.content) ? result.content.find((c: any) => c?.type === 'text') : undefined;
      if (first && typeof first.text === 'string') {
        try {
          payload = JSON.parse(first.text);
        } catch {
          payload = undefined;
        }
      }
    }
    if (payload === undefined || payload === null || typeof payload !== 'object') {
      throw new LocallistaError(
        result.isError ? 'The tool call failed.' : 'The tool answer could not be read.',
        { code: result.isError ? 'tool_error' : 'protocol_error' },
      );
    }
    return payload;
  }

  function compact<T extends Record<string, unknown>>(input: T): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined && value !== '') out[key] = value;
    }
    return out;
  }

  return {
    async markets() {
      const markets: Market[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 5; page++) {
        const url: string = `${baseUrl}${MARKETS_PATH}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`;
        const response = await send(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
        let body: any;
        try {
          body = await response.json();
        } catch {
          throw new LocallistaError('The markets answer was not valid JSON.', { code: 'protocol_error' });
        }
        for (const m of Array.isArray(body?.data) ? body.data : []) {
          markets.push({ code: String(m.code), name: String(m.name), url: String(m.url) });
        }
        cursor = typeof body?.next === 'string' && body.next ? body.next : null;
        if (!cursor) break;
      }
      return markets;
    },

    async searchBusinesses(input) {
      const raw = await callTool(
        'search_businesses',
        compact({ need: input.need, market: input.market, job: input.job, language: input.language }),
      );
      // Rebuild the answer from known fields only: ids and the `next` contact
      // hint the server adds are never carried through.
      const result: SearchBusinessesResult = { status: raw.status };
      for (const key of [
        'market',
        'job',
        'totalListed',
        'more',
        'extraWords',
        'language',
        'unknownLanguage',
        'prompt',
        'choices',
        'noMatch',
        'markets',
        'reason',
        'temporary',
        'error',
      ] as const) {
        if (raw[key] !== undefined) (result as any)[key] = raw[key];
      }
      if (Array.isArray(raw.businesses)) result.businesses = raw.businesses.map(pickBusiness);
      return result;
    },

    async listJobs(input = {}) {
      return (await callTool(
        'list_jobs',
        compact({ market: input.market, sector: input.sector, category: input.category }),
      )) as ListJobsResult;
    },

    async searchContent(input) {
      return (await callTool(
        'search_content',
        compact({ query: input.question, market: input.market, language: input.language, limit: input.limit }),
      )) as SearchContentResult;
    },
  };
}
