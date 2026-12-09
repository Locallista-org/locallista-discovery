# Locallista for agents and developers

[Locallista](https://www.locallista.com) is a marketplace of screened local professionals for people who need someone reliable in a city they did not grow up in. Members search by city and by the job (plumbers, electricians, cleaners, movers, lawyers, dentists, accountants and the rest of the catalogue) and get a shortlist of providers who were screened before listing. Every review is 100% phone-verified. On covered businesses, Locallista pays back the cost of having faulty completed work redone, up to €750 per service (the Locallista Guarantee, not available in Singapore). Free for expats.

The canonical agent page on the site is [Locallista for AI agents](https://www.locallista.com/en/agents). This repository collects that public contract, client configs, and directory manifests so an agent or a developer can find and connect Locallista without guessing.

## Who it is for

- An assistant helping someone in Amsterdam, Barcelona, Lisbon, Luxembourg, Madrid or Singapore find a local professional.
- A developer connecting Claude, Cursor, ChatGPT, Cline, LobeHub or another MCP client.
- A directory (the MCP Registry, Cursor Directory, LobeHub) that needs a manifest.

Locallista is the wrong tool for cities outside those markets, for buying products, or for an emergency. Emergencies need the local emergency number.

## Agent entry points

Start here, in this order:

| Resource | What it is |
| --- | --- |
| [llms.txt](https://www.locallista.com/llms.txt) | What Locallista is, when to use it, markets, and the guarantee. Linked from the home page as `rel="describedby"`. |
| [llms-full.txt](https://www.locallista.com/llms-full.txt) | Every live city and category guide, one line each. |
| [index.md](https://www.locallista.com/index.md) | Markdown for the home page. |
| [en/agents](https://www.locallista.com/en/agents) | How to connect, the tools, sign-in and the usage limits. [en/agents.md](https://www.locallista.com/en/agents.md) is the same page in Markdown. |
| [auth.md](https://www.locallista.com/auth.md) | What is public, what needs the person's account, and the OAuth steps. |
| [MCP server](https://www.locallista.com/mcp) | Streamable HTTP. Structured search and browse with no token. |

Any public HTML page also has Markdown. Append `.md` (`https://www.locallista.com/en/lis.md`) or send `Accept: text/markdown`. The response is `text/markdown` and names the HTML URL as `rel="canonical"`.

`/developers` and `/en/developers` redirect to `/en/agents`.

The home page also sends these `Link` headers:

- `<https://www.locallista.com/index.md>; rel="alternate"; type="text/markdown"`
- `</.well-known/api-catalog>; rel="api-catalog"`
- `</llms.txt>; rel="describedby"; type="text/plain"`
- `</.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`
- `<https://www.locallista.com/mcp>; rel="service"; title="Locallista MCP server"`

Discovery files:

- [API catalog](https://www.locallista.com/.well-known/api-catalog) (RFC 9727, `application/linkset+json`) names the MCP server and the public read-only API, and links the API to its [OpenAPI 3.1 spec](https://www.locallista.com/openapi.json).
- [MCP server card](https://www.locallista.com/.well-known/mcp/server-card.json): name `com.locallista/locallista`, version `1.1.0`, remote `https://www.locallista.com/mcp`.
- [OAuth protected resource](https://www.locallista.com/.well-known/oauth-protected-resource/mcp) (RFC 9728), scope `contacts`.
- [Authorization server](https://www.locallista.com/.well-known/oauth-authorization-server) (RFC 8414): authorization code, PKCE `S256`, public client registration.
- [robots.txt](https://www.locallista.com/robots.txt) allows the major search and assistant crawlers and lists the sitemap.

In a browser that supports WebMCP, public Locallista pages also register in-page tools (`document.modelContext`). The tool names and the pages that offer them are on the [agents page](https://www.locallista.com/en/agents). Nothing to install.

## Connect the MCP server

```text
https://www.locallista.com/mcp
```

Streamable HTTP. MCP clients POST to it. A browser that opens the address gets a short guide page (`Accept: text/markdown` or `/mcp.md` gives it as Markdown); any other GET returns HTTP 405. Search, job browse, markets, sign-in status and guide search work with no token. Contact details and "ask this business to get in touch" run only after the person signs in to their own free Locallista account and confirms. An agent never creates that account and never types a code or a password for them.

Step by step for Cline and the other clients: [llms-install.md](llms-install.md). Tool inputs, outputs and live examples: [docs/mcp.md](docs/mcp.md).

| Client | Config |
| --- | --- |
| Cursor Directory | [`.mcp.json`](.mcp.json) at the repository root |
| Cursor (project or global) | [`examples/cursor.mcp.json`](examples/cursor.mcp.json) as `.cursor/mcp.json` or `~/.cursor/mcp.json` |
| Claude Code | `claude mcp add --transport http locallista https://www.locallista.com/mcp` |
| Claude Desktop (local bridge) | [`examples/claude_desktop_config.json`](examples/claude_desktop_config.json) |
| Cline | [`examples/cline_mcp_settings.json`](examples/cline_mcp_settings.json) with `"type": "streamableHttp"` |
| Any other client | [`examples/mcp.json`](examples/mcp.json) |
| ChatGPT | Add a custom MCP connector with the URL above. Sign-in, when a tool needs it, is the person's Locallista account. |

Example prompts: [examples/prompts.md](examples/prompts.md).

How an agent should search and compare: [agent-skills/find-local-pros/SKILL.md](agent-skills/find-local-pros/SKILL.md). How it should browse the cities, services and Markdown pages: [agent-skills/browse-local-services/SKILL.md](agent-skills/browse-local-services/SKILL.md). The site serves both, byte for byte, with an index: https://www.locallista.com/.well-known/agent-skills/index.json.

## What a logged-out agent can show

Before sign-in, show a business as its name, service, category and service areas. A live search result also includes a page on www.locallista.com, the languages spoken, a score and one quoted review sentence. Quote that sentence only as the tool gave it. Contact details stay behind the person's own Locallista sign-in.

Contact details are for the person who asked, after they connect. They are not for this repository, another chat, or a directory listing.

## Markets and languages

Codes are what you send as `market`. Counts are the category totals published in `llms.txt` on 2026-12-08.

| Market | Code | Categories | Local-language pages |
| --- | --- | --- | --- |
| Lisbon, Portugal | `lis` | 178 | Portuguese, `/pt/lis` |
| Barcelona, Spain | `bcn` | 138 | Spanish, `/es/bcn` |
| Madrid, Spain | `mad` | 75 | Spanish, `/es/mad` |
| Luxembourg | `lux` | 57 | English |
| Amsterdam, Netherlands | `ams` | 58 | Dutch, `/nl/ams` |
| Singapore | `sin` | 50 | English |

The site UI is English (`/en`), Spanish (`/es`), Portuguese (`/pt`) and Dutch (`/nl`). A city page that has no translation sends the visitor to the English page. Category guides use the same English slug under the language prefix: `https://www.locallista.com/{language}/{market}/{category}`.

`list_markets` is the live list, including whether each city is open today.

## Directory files

These files are ready for the owner to submit. This repository does not publish them.

| File | Listing |
| --- | --- |
| [`server.json`](server.json) | Official MCP Registry (`registry.modelcontextprotocol.io`). Published on 9 Dec 2026 as `com.locallista/locallista` using DNS verification. Version `1.1.0`, remote streamable HTTP on www. Schema `2025-12-11`. |
| [`.mcp.json`](.mcp.json) | Cursor Directory. Points at `https://www.locallista.com/mcp`. |
| [`llms-install.md`](llms-install.md) | Install steps for Cline and other agents. |
| [`lhm.plugin.json`](lhm.plugin.json) | LobeHub plugin manifest (`identifier` `locallista`, `cloudEndpoint` on www, tools and resources taken from the live server). |
| [`assets/logo.png`](assets/logo.png) | 400×400 PNG. Scaled from the public icon at https://www.locallista.com/android-chrome-512x512.png (512×512, large enough to use). The wordmark SVG on the site is 114×26, so it is not the square mark. |

## Public read-only API

A small public REST API lists the cities Locallista covers. It is read-only and needs no key or sign-in, and it never returns a business's contact details.

| | |
| --- | --- |
| Endpoint | `GET https://www.locallista.com/api/public/v1/markets` (optional `limit` and `cursor`) |
| Spec | [OpenAPI 3.1](https://www.locallista.com/openapi.json) |
| Docs | [Locallista Public API](https://www.locallista.com/en/developers/api) |

```bash
curl -s "https://www.locallista.com/api/public/v1/markets"
```

For search, jobs and guides, use the MCP server above, or the command line tool and JavaScript client in [`packages/locallista`](packages/locallista) (`npx locallista search plumber lisbon`; not published to npm yet).

## License

Docs and example configs are MIT. See [LICENSE](LICENSE). [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) are the rules for changes and reports.
