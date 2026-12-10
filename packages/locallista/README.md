# locallista

The official command line tool and JavaScript client for [Locallista](https://www.locallista.com), the marketplace of screened, reviewed local professionals for people in Amsterdam, Barcelona, Lisbon, Luxembourg, Madrid and Singapore.

It uses Locallista's public search. No account, no API key, no sign-in, and no runtime dependencies (Node 18 or newer, built-in `fetch`).

## Install

```bash
npm install locallista
```

Or run it without installing:

```bash
npx locallista search plumber lisbon
```

## Command line

```bash
locallista markets
locallista search NEED... [--market lis] [--job ID] [--language he]
locallista jobs --market lis [--sector SLUG | --category SLUG]
locallista guides QUESTION... --market lis
```

Every command takes `--json` for machine output, plus `--help` and `--version`. Exit codes: `0` ok, `1` error, `2` usage.

### markets

Lists the cities Locallista covers, with the code to use as `--market`.

### search

```bash
npx locallista search plumber lisbon
npx locallista search "my kitchen tap leaks" --market lis --language en
```

If the last word is a market name or code (`lisbon`, `lis`), it is used as the market. Otherwise give `--market`.

Each result shows the business name, service, category, areas, languages, score, review count, one quote sentence and its page on www.locallista.com.

When your words fit more than one job, Locallista answers with choices instead of businesses. The tool prints them and exits 0. Repeat the same search with `--job ID` for the one that fits. `locallista jobs --market lis` browses every job, one step at a time: sectors, then categories (`--sector`), then jobs (`--category`).

### guides

```bash
npx locallista guides "what to check before hiring a plumber" --market lis
```

Searches Locallista's city and category guides and prices, and prints the passages with their page URLs.

## JavaScript

```js
import { createClient } from 'locallista';

const locallista = createClient();

const markets = await locallista.markets();

const answer = await locallista.searchBusinesses({
  need: 'my kitchen tap leaks',
  market: 'lis',
  language: 'en',
});

if (answer.status === 'found') {
  for (const business of answer.businesses ?? []) {
    console.log(business.name, business.score, business.url);
  }
} else if (answer.status === 'choose') {
  // Pick one of answer.choices, then search again with { job: choice.job }.
}

const jobs = await locallista.listJobs({ market: 'lis' });
const guides = await locallista.searchContent({ question: 'cost of a plumber', market: 'lis' });
```

The result types follow the output schemas the Locallista MCP server publishes. Errors are `LocallistaError`. A rate limit (HTTP 429) is reported once, with the wait from `Retry-After` in `error.retryAfterSeconds`. The client never retries by itself.

## What it does not do

The package reads public search only. It never asks for or stores a token and has no command for contact details or for asking a business to get in touch. Results hold the business name, service, category, areas, languages, score, review count, one quote sentence and its Locallista page, and nothing else.

To get a business's contact details, the person connects their own free Locallista account through the MCP server. How that works is on [www.locallista.com/en/agents](https://www.locallista.com/en/agents).

## Links

- Locallista for AI agents: https://www.locallista.com/en/agents
- Source and issues: https://github.com/Locallista-org/locallista-discovery

MIT license.
