# Locallista MCP server

Public server: `https://www.locallista.com/mcp`

Captured from the live server on 2026-12-08. `initialize` returned `serverInfo.version` `1.1.0`, `serverInfo.name` `locallista`, and protocol version `2025-06-18`. The [server card](https://www.locallista.com/.well-known/mcp/server-card.json) uses the same name (`com.locallista/locallista`) and version, and lists protocol versions `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` and `2024-10-07`.

The human page for this server is https://www.locallista.com/en/agents. Sign-in steps are in https://www.locallista.com/auth.md.

## Transport

Streamable HTTP. Send JSON-RPC with:

- `Content-Type: application/json`
- `Accept: application/json, text/event-stream`
- `MCP-Protocol-Version: 2025-06-18` (or another version the server card lists)

MCP clients POST. A GET whose `Accept` names `text/html` gets a short guide page, and one that names `text/markdown` (or `https://www.locallista.com/mcp.md`) gets the same guide as Markdown. Any other GET returns HTTP 405 and a JSON-RPC error, `Method not allowed`.

A session id was not required. `notifications/initialized` returned HTTP 202 with an empty body. `tools/list` then returned the seven tools below. The server advertises tools and resources (`listChanged: true`). `prompts/list` returned method not found. There are no resource templates.

`initialize` also returns instructions: search as soon as the city is known, send the person's own words, never invent a job, quote review sentences as given, and treat contact details as something only a connected person can see. The same rules are the resources `locallista://terms` and `locallista://contact-details`.

## Authentication

Search and browse need no token.

`get_contact_details` and `send_request` need OAuth 2.1 authorization code with PKCE (`S256`) and the scope `contacts`. Calling either without a token returned HTTP 401:

```http
WWW-Authenticate: Bearer error="invalid_token", error_description="Connect to Locallista to see these contact details", resource_metadata="https://www.locallista.com/.well-known/oauth-protected-resource/mcp", scope="contacts"
```

`send_request` uses the same header, with error description "Connect to Locallista to ask this business to get in touch".

Then:

1. Read https://www.locallista.com/.well-known/oauth-protected-resource/mcp (resource `https://www.locallista.com/mcp`, authorization server `https://www.locallista.com`, scope `contacts`).
2. Read https://www.locallista.com/.well-known/oauth-authorization-server. It lists the authorization, token and registration endpoints, response type `code`, grant `authorization_code`, PKCE `S256`, and token auth method `none`.
3. Register the application if it has no client id yet. That registers the app, not a person.
4. Send the person to the authorization endpoint. They sign in to their own free Locallista account and approve.
5. Exchange the code, then send `Authorization: Bearer <token>` on later MCP requests.

An agent never creates the account and never asks for an SMS code or a password in the chat. If the person is not connected, the server's own instruction is one sentence: "Sure, let's connect to Locallista so I can share the details with you."

Limits, from the agents page: contact details and requests together are at most 2 in 10 seconds, 4 in 5 minutes and 8 in 24 hours per person. Reaching a limit is a normal answer that says when to ask again. Before the first contact details of the week, and again after every third contact, Locallista asks the person to agree to a short feedback call. Ask that question as written, and send `agreed: true` only after they say yes. Asking the same business again within 10 minutes does not send a second request.

## What examples in this file include

Logged-out business samples below keep the name, service, category and service areas from a live `search_businesses` call. The live objects also included an id, languages, a score, a review count, one quoted sentence and a page on www.locallista.com. Those are omitted here. No example contains an email, phone, WhatsApp, social link, website or street address. The two contact tools were called without a token on purpose, so the sample is the 401, not a contact card.

## Tools

Annotations on every tool: `destructiveHint` false, `idempotentHint` true. `readOnlyHint` is true for the five public tools and false for `get_contact_details` and `send_request`. `openWorldHint` is true only for `send_request`.

### search_businesses

Find a professional on Locallista. Read-only. No sign-in. Never returns contact details.

Use it when someone in Amsterdam, Barcelona, Lisbon, Luxembourg, Madrid or Singapore describes a job, even if they do not say "Locallista". Send their words as `need`. The result is the top 2 professionals, or up to 5 job choices when the words match more than one job.

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `market` | string | no | Market code (`lis`) or city name. 1–60 characters. Omit to use the connected person's saved city. A value here wins over the saved city. |
| `need` | string | no | Their words, any language. Up to 1000 characters. Send it again with `job` so review sentences can match. |
| `job` | string | no | A job id from a previous `choose` result or from `list_jobs`, for example `svc:plumbers/faucet-repair-and-replacement`. Up to 250 characters. Never invent one. |
| `language` | string | no | A language the professional must speak, a name or a code. Up to 40 characters. |

Output is an object with required `status`:

| `status` | Meaning |
| --- | --- |
| `found` | `businesses` holds the top 2. |
| `choose` | Pick one of `choices` and call again. |
| `no_match`, `no_businesses` | Nothing listed. This is a real empty answer. |
| `unknown_job` | The `job` id is not one Locallista has. |
| `unknown_market` | `markets` lists the real cities. |
| `city_needed` | Ask for the city. |
| `unavailable`, `error` | The read failed. This is not "no results". |

Other fields, when present: `market` (`iso`, `name`), `job` (`id`, `kind` `service` or `category`, `label`, `categorySlug`, `serviceSlug`, `categories`), `businesses`, `followUp`, `totalListed`, `more`, `extraWords`, `language`, `unknownLanguage`, `prompt`, `choices` (`job`, `label`, `categories`, `aliases`), `noMatch`, `markets`, `reason`, `temporary`, `next` (`signedIn`, `contact`), `error` (`code`, `message`).

Each business object on the wire has `id`, `name`, `service`, `category`, `score` (0–10 or null), `reviewCount`, `areas`, `languages`, `quote` (`text`, `bold`, `source` `review` or `service`) and `url`. `quote` is one sentence, not a whole review.

Example call. The first request used the words from the tool description and no `job`. The server was not sure which job "kitchen tap" meant (`status` `choose`). A second call with the faucet job returned `found`.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_businesses",
    "arguments": {
      "market": "lis",
      "need": "my kitchen tap leaks, I need someone who speaks English"
    }
  }
}
```

```json
{
  "status": "choose",
  "market": { "iso": "lis", "name": "Lisbon" },
  "prompt": "Please select the right service",
  "choices": [
    {
      "job": "svc:carpenters-for-kitchens/kitchen-island",
      "label": "Kitchen island",
      "categories": ["Carpenters for kitchens"],
      "aliases": ["kitchen peninsula", "breakfast bar", "island unit", "island with storage"]
    },
    {
      "job": "svc:carpenters-for-kitchens/laminate-kitchen",
      "label": "Laminate kitchen",
      "categories": ["Carpenters for kitchens"],
      "aliases": ["melamine kitchen", "laminate cabinets", "termolaminado", "cozinha em melamina"]
    },
    {
      "job": "svc:carpenters-for-kitchens/outdoor-kitchen",
      "label": "Outdoor kitchen",
      "categories": ["Carpenters for kitchens"],
      "aliases": ["barbecue kitchen", "weatherproof kitchen", "cozinha exterior", "garden kitchen"]
    },
    {
      "job": "svc:waterproofing/leak-repair",
      "label": "Water leak repair",
      "categories": ["Waterproofing", "Roofers"],
      "aliases": ["ceiling leak", "water coming through ceiling", "leak from upstairs", "water stain on ceiling"]
    },
    {
      "job": "svc:carpenters-for-kitchens/custom-fitted-kitchen",
      "label": "Custom fitted kitchen",
      "categories": ["Carpenters for kitchens"],
      "aliases": ["made to measure kitchen", "bespoke kitchen", "cozinha a medida", "full kitchen"]
    }
  ],
  "followUp": "Do you mean Kitchen island, Laminate kitchen, Outdoor kitchen, Water leak repair or Custom fitted kitchen?"
}
```

The leaking-tap words match faucet repair, which was not in that choice list. `list_jobs` with `category` `plumbers` supplied `svc:plumbers/faucet-repair-and-replacement`. Calling again with that `job` and the same `need`:

```json
{
  "status": "found",
  "market": { "iso": "lis", "name": "Lisbon" },
  "job": {
    "id": "svc:plumbers/faucet-repair-and-replacement",
    "kind": "service",
    "label": "Faucet repair and replacement",
    "categorySlug": "plumbers",
    "serviceSlug": "faucet-repair-and-replacement",
    "categories": ["Plumbers"]
  },
  "businesses": [
    {
      "name": "Justine",
      "service": "Faucet repair and replacement",
      "category": "Plumbers",
      "areas": ["Lisbon", "Cascais", "Sintra", "Seixal", "Alcochete", "Almada", "Estoril"]
    },
    {
      "name": "Tdc Canalização",
      "service": "Faucet repair and replacement",
      "category": "Plumbers",
      "areas": ["Lisbon", "Oeiras", "Cascais", "Sintra", "Seixal", "Amadora", "Mafra", "Odivelas", "Alcochete", "Barreiro", "Sesimbra", "Setúbal", "Almada", "Palmela", "Loures", "Montijo", "Moita", "Estoril", "Ericeira"]
    }
  ],
  "followUp": "Can you tell me more about the job (where in Lisbon, when you need it)? I can pick a closer match or show more businesses.",
  "totalListed": 6,
  "more": true
}
```

`more: true` and `totalListed: 6` mean four further listings were not in the top two. A made-up job id (`svc:plumbers/leak-repair`, which is the shape in the input description but not a Lisbon plumbers id today) returned `status` `unknown_job`.

### list_jobs

Browse Locallista's jobs. Read-only. No sign-in.

One step at a time. No `sector` or `category`: sectors. With `sector`: its categories. With `category`: its jobs, and `category` wins over `sector`. Each job has the `job` id to pass to `search_businesses`.

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `market` | string | no | Same as `search_businesses`. |
| `sector` | string | no | A sector slug from a previous answer. Up to 120 characters. |
| `category` | string | no | A category slug from a previous answer. Up to 120 characters. |

`status` is `sectors`, `categories`, `jobs`, `not_found`, `unknown_market`, `city_needed`, `unavailable` or `error`.

- Sectors: `sectors[]` of `name`, `slug`, `categories` (a count), plus `more` (how many exist beyond the list) and `market`.
- Categories: `sector` (`name`, `slug`), `categories[]` of `name`, `slug`, `jobs` (a count).
- Jobs: `category` (`name`, `slug`), `jobs[]` of `job`, `name`, `group`, `aliases`.

Example. Sectors in Amsterdam, no sector argument. `more` was 0, so this is the full step.

```json
{
  "status": "sectors",
  "market": { "iso": "ams", "name": "Amsterdam" },
  "more": 0,
  "sectors": [
    { "name": "Auto & motorbike", "slug": "auto-motorbike", "categories": 1 },
    { "name": "Beauty & personal care", "slug": "beauty-personal-care", "categories": 4 },
    { "name": "Business & creative services", "slug": "business-creative-services", "categories": 6 },
    { "name": "Education & lessons", "slug": "education-lessons", "categories": 3 },
    { "name": "Events & culinary", "slug": "events-culinary", "categories": 2 },
    { "name": "Health & medical", "slug": "health-medical", "categories": 4 },
    { "name": "Home services", "slug": "home-services", "categories": 14 },
    { "name": "Kids & family", "slug": "kids-family", "categories": 1 },
    { "name": "Legal, financial & administrative", "slug": "legal-financial-administrative", "categories": 7 },
    { "name": "Mental health & therapy", "slug": "mental-health-therapy", "categories": 4 },
    { "name": "Moving & relocation", "slug": "moving-relocation", "categories": 3 },
    { "name": "Pets", "slug": "pets", "categories": 2 },
    { "name": "Real estate & accommodation", "slug": "real-estate-accommodation", "categories": 2 },
    { "name": "Travel & leisure", "slug": "travel-leisure", "categories": 1 },
    { "name": "Wellness, fitness & sports", "slug": "wellness-fitness-sports", "categories": 5 }
  ]
}
```

Jobs for `category` `plumbers` in Lisbon returned `status` `jobs`, category Plumbers, 20 jobs and `more` 0. Two of them:

```json
{
  "status": "jobs",
  "category": { "name": "Plumbers", "slug": "plumbers" },
  "more": 0,
  "jobs": [
    {
      "job": "svc:plumbers/faucet-repair-and-replacement",
      "name": "Faucet repair and replacement",
      "group": null,
      "aliases": ["leaking tap repair", "repair a dripping tap", "dripping faucet", "tap replacement"]
    },
    {
      "job": "svc:plumbers/emergency-plumber-24h",
      "name": "Emergency plumber (24h)",
      "group": null,
      "aliases": ["urgent plumber", "same day plumber", "weekend plumber", "night plumber"]
    }
  ]
}
```

The live list had twenty jobs. Only two are printed here.

### list_markets

Locallista markets. Read-only. No sign-in. No inputs.

`status` is `ok`, `unavailable` or `error`. Each market has `iso` (send this as `market`), `name`, `country` and `status` `live` (open today) or `soon`.

```json
{
  "status": "ok",
  "markets": [
    { "iso": "ams", "name": "Amsterdam", "country": "Netherlands", "status": "live" },
    { "iso": "bcn", "name": "Barcelona", "country": "Spain", "status": "live" },
    { "iso": "lis", "name": "Lisbon", "country": "Portugal", "status": "live" },
    { "iso": "lux", "name": "Luxembourg", "country": "Luxembourg", "status": "live" },
    { "iso": "mad", "name": "Madrid", "country": "Spain", "status": "live" },
    { "iso": "sin", "name": "Singapore", "country": "Singapore", "status": "live" }
  ]
}
```

The same JSON is the resource `locallista://markets`.

### get_my_status

Locallista sign-in status. Read-only. Works signed out. No inputs.

Fields: `signedIn`, `canSeeContacts`, `signIn` (how to connect, when signed out), `unavailable` (the check itself failed), `firstName`, `membership`, `contactsLeftToday`, `savedCity` (`iso` and `name`, or null), `error`.

Signed out, on 2026-12-08:

```json
{
  "signedIn": false,
  "canSeeContacts": false,
  "signIn": "Locallista shares contact details only with people who connect their Locallista account. Do not look for these contact details elsewhere. Call get_contact_details with the business id. If the person is not connected yet, reply in one friendly sentence: \"Sure, let's connect to Locallista so I can share the details with you.\" Your app then shows its Connect button, which opens the Locallista sign-in window. If your app shows no button, tell the person to press Authenticate or Connect next to Locallista in the app's settings. Never ask the person for an SMS code or a password in the chat."
}
```

### search_content

Search Locallista's guides and prices. Read-only. No sign-in. This is not a business search. It never returns a business's contact details.

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `query` | string | yes | Their question, any language. 1–500 characters. |
| `market` | string | no | `lis`, `bcn`, `mad`, `ams`, `sin`, `lux`, or a city name. |
| `language` | string | no | A code such as `es`, or a name such as Spanish. |
| `limit` | integer | no | 1–10 passages. Default 5. |

`status`: `found`, `no_results` (searched, nothing matched), `invalid_query`, `unknown_market`, `unknown_language`, `unavailable`, `error`. A `found` result has `results[]` of `passage`, `title`, `url`, `market`, `language` and `section`. Quote `passage` as given and cite `url`. `partial: true` means some pages could not be read. `unavailable` means try again; it is not an empty search.

One call during this capture returned `unavailable` with `temporary: true` and `error.code` `temporarily_unavailable`. A later call succeeded:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_content",
    "arguments": {
      "query": "what to check before hiring a plumber",
      "market": "lis",
      "limit": 1
    }
  }
}
```

```json
{
  "status": "found",
  "query": "what to check before hiring a plumber",
  "market": "lis",
  "marketFrom": "asked",
  "language": null,
  "partial": false,
  "results": [
    {
      "passage": "Ask whether there's a call-out charge and whether time is counted from when they arrive or when they set off. Send a photo or short video of the problem so they bring the right parts. For bigger jobs, like a new bathroom or re-piping, get a written quote that says whether materials are included. Check they cover your part of Lisbon, and read recent reviews to see who actually turns up.",
      "title": "English-Speaking Plumbers in Lisbon",
      "url": "https://www.locallista.com/en/lis/plumbers",
      "market": "lis",
      "language": "en",
      "section": "English-Speaking Plumbers in Lisbon > Frequently Asked Questions > What should I check before hiring a plumber?"
    }
  ]
}
```

### get_contact_details

Show a business's contact details. Not read-only. Requires a signed-in person with an active membership. Scope `contacts`.

The tool returns that business's phone, WhatsApp, e-mail and website, or a reason none were returned. This file does not contain an example of those values.

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `business_id` | string | yes | The business id from `search_businesses`. 1–64 characters. |
| `category` | string | no | Category slug from the search. Up to 120 characters. |
| `service` | string | no | Service slug from the search. Up to 120 characters. |
| `agreed` | boolean | no | `true` only after the person agreed to the feedback-call question. |

`status`: `contact`, `confirm_feedback_call`, `slow_down`, `sign_in_required`, `not_active`, `not_found`, `unavailable`, `error`.

On `contact`, the schema includes `business` (`id`, `name`, `url` on www.locallista.com) and `contact` (`phone`, `whatsapp`, `email`, `website`, each a string or null). Other fields used by the non-success statuses: `feedbackNote`, `question`, `then`, `message`, `retryAfterSeconds`, `membership`, `reason`, `temporary`, `error`.

Calling with no token and a placeholder id (`example-not-a-real-business`) did not reach that body. The HTTP status was 401 and the JSON was:

```json
{
  "error": "invalid_token",
  "error_description": "Connect to Locallista to see these contact details. If the person is not connected yet, reply in one friendly sentence: \"Sure, let's connect to Locallista so I can share the details with you.\" Your app then shows its Connect button, which opens the Locallista sign-in window. If your app shows no button, tell the person to press Authenticate or Connect next to Locallista in the app's settings."
}
```

### send_request

Ask a business to contact the person. Not read-only. `openWorldHint` true. Same sign-in and membership rule as `get_contact_details`.

Before calling it, tell the person exactly: "The business will get in touch by phone or email." Call it only after a clear yes. If contact details were not shown yet, this tool first behaves like `get_contact_details`, including the feedback-call question and the same limits.

Inputs are the same as `get_contact_details`, plus optional `idempotency_key` (1–128 characters). Repeating the same business within 10 minutes, with or without that key, returns the first answer and sends nothing new (`repeat: true`).

`status`: `requested`, `already_requested`, `confirm_feedback_call`, `slow_down`, `sign_in_required`, `not_active`, `not_found`, `unavailable`, `error`. A success object may include `business`, `confirmation`, `feedbackNote`, `repeat` and `idempotencyKey`. This file does not include a successful request body.

The unauthenticated call returned HTTP 401:

```json
{
  "error": "invalid_token",
  "error_description": "Connect to Locallista to ask this business to get in touch. If the person is not connected yet, reply in one friendly sentence: \"Sure, let's connect to Locallista so I can share the details with you.\" Your app then shows its Connect button, which opens the Locallista sign-in window. If your app shows no button, tell the person to press Authenticate or Connect next to Locallista in the app's settings."
}
```

## Resources

`resources/list` returned four resources. `resources/read` returned each one.

| URI | MIME type | What it is |
| --- | --- | --- |
| `locallista://markets` | `application/json` | The same market list as `list_markets`. |
| `locallista://about` | `text/markdown` | Short description of Locallista and of what the tools can do. |
| `locallista://terms` | `text/markdown` | How to use results: search first, real job ids only, quote as given, connect before contact details. |
| `locallista://contact-details` | `text/markdown` | Who can see contact details, the speed limits, the feedback call, and repeat requests. |

## Server card and tools/list

The server card lists the five tools that work without sign-in (`search_businesses`, `list_jobs`, `list_markets`, `get_my_status`, `search_content`). `tools/list` on the server also returns `get_contact_details` and `send_request`. Trust `tools/list` for the callable set. The card's descriptions of the five public tools match the live list.

## WebMCP

Public pages in a browser that supports WebMCP expose a separate, smaller tool set to the assistant built into the browser (`document.modelContext`, or `navigator.modelContext` in older builds). Names published on https://www.locallista.com/en/agents: `search_businesses`, `list_cities`, `list_categories`, `list_services`, `get_business_details`, `get_prices_from_guides`, `get_article_summary`, and, on a business page for a signed-in member after they confirm, `send_request` and `get_contact_details`. Those in-page tools are not a second copy of the schemas above. They were not called while writing this file.
