# Contributing

This repository is public documentation and client config for [Locallista](https://www.locallista.com). The MCP server itself is hosted at `https://www.locallista.com/mcp`. Changes here do not change that server.

## What to update

When the live site or server changes, refresh the docs from public pages only:

- https://www.locallista.com/llms.txt
- https://www.locallista.com/llms-full.txt
- https://www.locallista.com/en/agents
- https://www.locallista.com/auth.md
- https://www.locallista.com/.well-known/mcp/server-card.json
- `tools/list` on `https://www.locallista.com/mcp`

Keep `server.json` `version` aligned with the server card and with `initialize` `serverInfo.version`. The registry name stays `com.locallista/locallista`. `description` must be 100 characters or fewer.

## Rules for this repository

- Do not add a business's email, phone, WhatsApp, social link, website, or street address, including inside examples. A logged-out example may show a business's name, service areas, description, services and categories.
- Use `www.locallista.com` URLs only.
- Do not commit keys, tokens, or credentials. OAuth client secrets do not belong here. The public server uses public clients with PKCE (`token_endpoint_auth_method` `none`).
- If you quote Locallista's review claim, copy it from the live `llms.txt` line. The current sentence is "Every review is 100% phone-verified."
- The public read-only API has one endpoint today, `GET https://www.locallista.com/api/public/v1/markets`, described at https://www.locallista.com/openapi.json and https://www.locallista.com/en/developers/api. Do not describe other REST endpoints as available until they are live in that spec.
- Do not submit `server.json` or `lhm.plugin.json` to a registry from a pull request. The domain owner publishes those listings.

The license for these docs and configs is MIT. See `LICENSE`.
