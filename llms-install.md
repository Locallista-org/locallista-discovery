# Install Locallista MCP

This file is for an agent installing Locallista (Cline and similar). The server is already hosted. There is nothing to clone, build, or run, and there is no API key.

- Endpoint: `https://www.locallista.com/mcp`
- Transport: Streamable HTTP. MCP clients POST to it. A browser that opens the address gets a short guide (`Accept: text/markdown` or `/mcp.md` gives the same guide as Markdown); any other GET returns HTTP 405.
- Protocol: the server completed `initialize` with `2025-06-18`. The server card also lists `2025-11-25`, `2025-03-26`, `2024-11-05` and `2024-10-07`.
- Auth: none for search and browse. `get_contact_details` and `send_request` use OAuth 2.1 with PKCE, scope `contacts`. The person signs in to their own free Locallista account. Do not invent a token, and do not ask the person for a code or a password in chat.
- Docs: https://www.locallista.com/en/agents

## Cline

Merge this into the existing `mcpServers` object. Do not replace other servers.

Cline's CLI file is `~/.cline/data/settings/cline_mcp_settings.json` (override with `CLINE_MCP_SETTINGS_PATH`). In the IDE extension, open the MCP Servers icon, then Configure, then Configure MCP Servers.

`type` must be `streamableHttp`. If it is omitted, Cline assumes the legacy SSE transport.

```json
{
  "mcpServers": {
    "locallista": {
      "type": "streamableHttp",
      "url": "https://www.locallista.com/mcp",
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

Leave `autoApprove` empty. Contact tools must wait for the person to connect and to confirm.

The same JSON is in `examples/cline_mcp_settings.json`.

You can also add it from the Remote Servers tab: name `locallista`, URL `https://www.locallista.com/mcp`, transport Streamable HTTP.

## Cursor

Project file `.cursor/mcp.json`, or global `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "locallista": {
      "url": "https://www.locallista.com/mcp"
    }
  }
}
```

The same object is the repository root `.mcp.json`, for Cursor Directory. Restart Cursor or let it reload MCP after saving.

## Claude

Claude Code:

```sh
claude mcp add --transport http locallista https://www.locallista.com/mcp
```

Claude Desktop, when the config only starts a local process, uses `examples/claude_desktop_config.json` (`npx -y mcp-remote` against the same URL). A Claude app with a connectors screen takes the URL directly. The person approves sign-in in the Locallista window when a tool needs it.

## Generic client

```json
{
  "mcpServers": {
    "locallista": {
      "type": "streamable-http",
      "url": "https://www.locallista.com/mcp"
    }
  }
}
```

Send `Content-Type: application/json` and `Accept: application/json, text/event-stream`. See `docs/mcp.md` for `initialize` and `tools/list`.

## Check that it works

1. `tools/list` returns seven tools: `search_businesses`, `list_jobs`, `list_markets`, `get_my_status`, `search_content`, `get_contact_details`, `send_request`.
2. Call `list_markets` with no arguments. Expect `status` `ok` and the live cities.
3. Call `search_businesses` with the person's own words and a market code such as `lis`. Expect businesses, or `choose` with job ids. Do not invent a job id.
4. Calling `get_contact_details` without a token returns HTTP 401 and `WWW-Authenticate` pointing at `https://www.locallista.com/.well-known/oauth-protected-resource/mcp`. That is the connect step, not a failed install.

A useful first prompt: "Find me an English-speaking plumber in Lisbon on Locallista."
