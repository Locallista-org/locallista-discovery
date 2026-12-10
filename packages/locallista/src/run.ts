import { LocallistaError } from './client.js';
import type { LocallistaClient } from './client.js';
import { VERSION } from './version.js';
import type {
  Business,
  ListJobsResult,
  Market,
  SearchBusinessesResult,
  SearchContentResult,
} from './types.js';

export interface RunIo {
  client: LocallistaClient;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;

const HELP = `locallista ${VERSION}
Search Locallista's reviewed local professionals from the command line.

Usage:
  locallista markets
  locallista search NEED... [--market lis] [--job ID] [--language he]
  locallista jobs --market lis [--sector SLUG | --category SLUG]
  locallista guides QUESTION... --market lis

Examples:
  npx locallista search plumber lisbon
  npx locallista search "my tap leaks" --market lis --json

Options:
  --market, -m CODE   Market code (lis, bcn, mad, ams, sin, lux) or city name
  --job ID            A job id from a "choose" answer or from "jobs"
  --language LANG     A language the professional must speak
  --sector SLUG       jobs: a sector slug from an earlier answer
  --category SLUG     jobs: a category slug from an earlier answer
  --json              Print machine readable JSON
  --help, -h          Show this help
  --version, -v       Show the version

For search, "search plumber lisbon" works: when the last word is a market
name or code, it is used as the market. Otherwise give --market.

Exit codes: 0 ok, 1 error, 2 usage.
No sign-in. Contact details are not available here; see
https://www.locallista.com/en/agents
`;

class UsageError extends Error {}

interface Parsed {
  command: string | undefined;
  words: string[];
  flags: Map<string, string>;
  json: boolean;
  help: boolean;
  version: boolean;
}

const VALUE_FLAGS = new Map<string, string>([
  ['--market', 'market'],
  ['-m', 'market'],
  ['--job', 'job'],
  ['--language', 'language'],
  ['--sector', 'sector'],
  ['--category', 'category'],
]);

function parseArgs(argv: string[]): Parsed {
  const parsed: Parsed = { command: undefined, words: [], flags: new Map(), json: false, help: false, version: false };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === '--json') parsed.json = true;
    else if (arg === '--help' || arg === '-h') parsed.help = true;
    else if (arg === '--version' || arg === '-v') parsed.version = true;
    else if (arg.startsWith('-') && arg.length > 1) {
      const eq = arg.indexOf('=');
      const name = eq === -1 ? arg : arg.slice(0, eq);
      const key = VALUE_FLAGS.get(name);
      if (!key) throw new UsageError(`Unknown option ${name}.`);
      let value: string | undefined;
      if (eq !== -1) value = arg.slice(eq + 1);
      else {
        value = argv[++i];
      }
      if (value === undefined || value === '') throw new UsageError(`Option ${name} needs a value.`);
      parsed.flags.set(key, value);
    } else positional.push(arg);
  }
  parsed.command = positional[0];
  parsed.words = positional.slice(1);
  return parsed;
}

/** Third party text (names, quotes) is data: drop terminal control characters. */
function clean(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function marketLabel(market: SearchBusinessesResult['market']): string {
  if (!market) return '';
  return typeof market === 'string' ? market : market.name;
}

function formatBusiness(b: Business, index: number): string {
  const lines: string[] = [];
  lines.push(`${index}. ${clean(b.name)}`);
  const what = [b.service, b.category].filter((x): x is string => Boolean(x)).map(clean);
  if (what.length) lines.push(`   ${what.join(' / ')}`);
  const score = b.score === null ? 'no score yet' : `score ${b.score}`;
  lines.push(`   ${score}, ${b.reviewCount} review${b.reviewCount === 1 ? '' : 's'}`);
  if (b.areas.length) lines.push(`   Areas: ${b.areas.map(clean).join(', ')}`);
  if (b.languages.length) lines.push(`   Languages: ${b.languages.map(clean).join(', ')}`);
  if (b.quote) lines.push(`   "${clean(b.quote.text)}"`);
  lines.push(`   ${b.url}`);
  return lines.join('\n');
}

function printSearch(result: SearchBusinessesResult, io: RunIo): number {
  const out = io.stdout;
  switch (result.status) {
    case 'found': {
      const job = result.job && typeof result.job === 'object' ? clean(result.job.label) : '';
      const head = [marketLabel(result.market), job].filter(Boolean).join(': ');
      if (head) out(`${head}\n\n`);
      (result.businesses ?? []).forEach((b, i) => out(`${formatBusiness(b, i + 1)}\n\n`));
      if (result.more && result.totalListed) {
        out(`${result.businesses?.length ?? 0} of ${result.totalListed} listed. Add more detail to the need, or pick a job, to narrow it.\n`);
      }
      return EXIT_OK;
    }
    case 'choose': {
      out(`${clean(result.prompt ?? 'Which of these do you mean?')}\n\n`);
      for (const choice of result.choices ?? []) {
        const cats = choice.categories.length ? ` (${choice.categories.map(clean).join(', ')})` : '';
        out(`  ${choice.job}\n    ${clean(choice.label)}${cats}\n`);
      }
      out('\nRepeat the search with --job ID, for example: --job ' + (result.choices?.[0]?.job ?? 'ID') + '\n');
      return EXIT_OK;
    }
    case 'no_match':
    case 'no_businesses':
      out(`${clean(result.noMatch ?? 'Nothing is listed for that yet.')}\n`);
      return EXIT_OK;
    case 'unknown_job':
      io.stderr('That job id is not one Locallista has. Use "locallista jobs --market CODE" to list the real ones.\n');
      return EXIT_USAGE;
    case 'unknown_market':
    case 'city_needed':
      io.stderr('Locallista needs a market it covers. Run "locallista markets" for the list, then use --market CODE.\n');
      return EXIT_USAGE;
    default:
      io.stderr('Locallista could not read the answer just now. This is not "no results". Try again later.\n');
      return EXIT_ERROR;
  }
}

function printJobs(result: ListJobsResult, io: RunIo): number {
  const out = io.stdout;
  switch (result.status) {
    case 'sectors':
      out(`Sectors${result.market ? ` in ${marketLabel(result.market)}` : ''}:\n`);
      for (const s of result.sectors ?? []) out(`  ${s.slug}  ${clean(s.name)} (${s.categories} categories)\n`);
      out('\nNext: locallista jobs --market CODE --sector SLUG\n');
      return EXIT_OK;
    case 'categories':
      out(`Categories in ${clean(result.sector?.name ?? 'sector')}:\n`);
      for (const c of result.categories ?? []) out(`  ${c.slug}  ${clean(c.name)} (${c.jobs} jobs)\n`);
      out('\nNext: locallista jobs --market CODE --category SLUG\n');
      return EXIT_OK;
    case 'jobs':
      out(`Jobs in ${clean(result.category?.name ?? 'category')}:\n`);
      for (const j of result.jobs ?? []) out(`  ${j.job}\n    ${clean(j.name)}\n`);
      out('\nNext: locallista search NEED --market CODE --job ID\n');
      return EXIT_OK;
    case 'not_found':
      io.stderr('Locallista has no such sector or category. Run "locallista jobs --market CODE" to start again.\n');
      return EXIT_USAGE;
    case 'unknown_market':
    case 'city_needed':
      io.stderr('Locallista needs a market it covers. Run "locallista markets" for the list, then use --market CODE.\n');
      return EXIT_USAGE;
    default:
      io.stderr('Locallista could not read the answer just now. This is not "no results". Try again later.\n');
      return EXIT_ERROR;
  }
}

function printGuides(result: SearchContentResult, io: RunIo): number {
  const out = io.stdout;
  switch (result.status) {
    case 'found': {
      (result.results ?? []).forEach((r, i) => {
        out(`${i + 1}. ${clean(r.title)}\n`);
        if (r.section) out(`   ${clean(r.section)}\n`);
        out(`   ${clean(r.passage)}\n   ${r.url}\n\n`);
      });
      if (result.partial) out('Some pages could not be read, so this may be incomplete.\n');
      return EXIT_OK;
    }
    case 'no_results':
      out('No guide matched that question.\n');
      return EXIT_OK;
    case 'invalid_query':
      io.stderr('That question could not be used. Try a shorter one.\n');
      return EXIT_USAGE;
    case 'unknown_market':
      io.stderr('Locallista needs a market it covers. Run "locallista markets" for the list, then use --market CODE.\n');
      return EXIT_USAGE;
    case 'unknown_language':
      io.stderr('Locallista does not know that language.\n');
      return EXIT_USAGE;
    default:
      io.stderr('Locallista could not read the answer just now. This is not "no results". Try again later.\n');
      return EXIT_ERROR;
  }
}

function printMarkets(markets: Market[], io: RunIo): void {
  for (const m of markets) io.stdout(`${m.code.padEnd(5)}${clean(m.name)}  ${m.url}\n`);
}

function exitForResult(status: string, usageStatuses: string[], okStatuses: string[]): number {
  if (okStatuses.includes(status)) return EXIT_OK;
  if (usageStatuses.includes(status)) return EXIT_USAGE;
  return EXIT_ERROR;
}

export async function run(argv: string[], io: RunIo): Promise<number> {
  try {
    const parsed = parseArgs(argv);
    if (parsed.version) {
      io.stdout(`${VERSION}\n`);
      return EXIT_OK;
    }
    if (parsed.help || !parsed.command || parsed.command === 'help') {
      io.stdout(HELP);
      return parsed.help || parsed.command === 'help' ? EXIT_OK : EXIT_USAGE;
    }
    const { client } = io;
    const market = parsed.flags.get('market');

    switch (parsed.command) {
      case 'markets': {
        if (parsed.words.length) throw new UsageError('"markets" takes no arguments.');
        const markets = await client.markets();
        if (parsed.json) io.stdout(`${JSON.stringify(markets, null, 2)}\n`);
        else printMarkets(markets, io);
        return EXIT_OK;
      }

      case 'search': {
        let words = [...parsed.words];
        let chosenMarket = market;
        if (!chosenMarket) {
          const last = words[words.length - 1];
          if (last !== undefined) {
            const markets = await client.markets();
            const needle = last.toLowerCase();
            const hit = markets.find((m) => m.code.toLowerCase() === needle || m.name.toLowerCase() === needle);
            if (hit) {
              chosenMarket = hit.code;
              words = words.slice(0, -1);
            }
          }
        }
        if (!chosenMarket) {
          throw new UsageError(
            'Which city? Give --market CODE, or end the words with a city, for example: locallista search plumber lisbon',
          );
        }
        const job = parsed.flags.get('job');
        if (!words.length && !job) throw new UsageError('Say what you need, for example: locallista search plumber lisbon');
        const result = await client.searchBusinesses({
          need: words.join(' '),
          market: chosenMarket,
          ...(job ? { job } : {}),
          ...(parsed.flags.get('language') ? { language: parsed.flags.get('language') as string } : {}),
        });
        if (parsed.json) {
          io.stdout(`${JSON.stringify(result, null, 2)}\n`);
          return exitForResult(result.status, ['unknown_job', 'unknown_market', 'city_needed'], ['found', 'choose', 'no_match', 'no_businesses']);
        }
        return printSearch(result, io);
      }

      case 'jobs': {
        if (!market) throw new UsageError('Which city? Give --market CODE, for example: locallista jobs --market lis');
        if (parsed.words.length) throw new UsageError('"jobs" takes options only.');
        const sector = parsed.flags.get('sector');
        const category = parsed.flags.get('category');
        const result = await client.listJobs({
          market,
          ...(sector ? { sector } : {}),
          ...(category ? { category } : {}),
        });
        if (parsed.json) {
          io.stdout(`${JSON.stringify(result, null, 2)}\n`);
          return exitForResult(result.status, ['not_found', 'unknown_market', 'city_needed'], ['sectors', 'categories', 'jobs']);
        }
        return printJobs(result, io);
      }

      case 'guides': {
        if (!parsed.words.length) throw new UsageError('Ask a question, for example: locallista guides "what to check before hiring a plumber" --market lis');
        if (!market) throw new UsageError('Which city? Give --market CODE.');
        const language = parsed.flags.get('language');
        const result = await client.searchContent({
          question: parsed.words.join(' '),
          market,
          ...(language ? { language } : {}),
        });
        if (parsed.json) {
          io.stdout(`${JSON.stringify(result, null, 2)}\n`);
          return exitForResult(result.status, ['invalid_query', 'unknown_market', 'unknown_language'], ['found', 'no_results']);
        }
        return printGuides(result, io);
      }

      default:
        throw new UsageError(`Unknown command "${parsed.command}". Run "locallista --help".`);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`${error.message}\n`);
      return EXIT_USAGE;
    }
    if (error instanceof LocallistaError) {
      io.stderr(`${error.message}\n`);
      return EXIT_ERROR;
    }
    io.stderr(`Unexpected error: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_ERROR;
  }
}
