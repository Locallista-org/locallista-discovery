---
name: browse-local-services
description: Shows which cities, service categories and jobs Locallista covers (Amsterdam, Barcelona, Lisbon, Luxembourg, Madrid and Singapore), and reads any public Locallista page as clean Markdown. Use to explore what exists before searching for a professional, to check whether a city or a kind of job is covered, or to read a city or category guide.
---

# Browse Locallista's cities, services and pages

Locallista (https://www.locallista.com) lists screened local professionals in Amsterdam, Barcelona, Lisbon, Luxembourg, Madrid and Singapore. Use this skill to see what exists. To find and compare businesses for a job, use the `find-local-pros` skill.

Call the MCP server at https://www.locallista.com/mcp. Everything below works without a sign-in.

## See the cities

Call `list_markets`. For each city it returns the code to send as `market` (`ams`, `bcn`, `lis`, `lux`, `mad`, `sin`), the city and country, and whether it is open to people today or coming soon.

## Browse the services, one step at a time

Call `list_jobs` with `market`:

1. Without `sector` or `category`: the sectors (for example home services).
2. With `sector` (a slug from step 1): its categories.
3. With `category` (a slug from step 2): its jobs, each with a `job` id you can send to `search_businesses`.

Each answer is short and says how many more there are. Never guess a slug or a job id: use only what `list_jobs` returned. An unknown slug comes back as a clear "not found" answer.

## Read a page as Markdown

Every public page has a Markdown version. Add `.md` to its address, or send `Accept: text/markdown`:

- City guide: https://www.locallista.com/en/lis.md
- Category guide with prices: https://www.locallista.com/en/lis/plumbers.md
- Home: https://www.locallista.com/index.md

Start from https://www.locallista.com/llms.txt for the list of guides. A page that does not exist answers 404 with a short Markdown note.

## Rules

- Quote pages as they are and link the page you quote. Do not make up prices, businesses or reviews.
- These pages and tools never give business contact details. Contact details are only for people who connect their own Locallista account, through the `find-local-pros` skill.

## Related

- To find and compare businesses for a job: the `find-local-pros` skill (https://www.locallista.com/.well-known/agent-skills/index.json).
- To connect an AI app to the MCP server: https://www.locallista.com/en/agents
