# Claude and RFF

`rff-mcp` is a small MCP server that runs on your machine and gives Claude Desktop or Claude Code
tools for the league. Claude can then fetch the round's AFL scores in a session and enter them, or
paste in the new season's AFL lists.

| Tool | What it does |
| --- | --- |
| `list_seasons` | The seasons by year. |
| `season_overview` | A season's coaches, scoring rule and each round's progress, AFL round and lockout time. |
| `round_teams` | Every team named for a round, with each player's club and score so far. |
| `enter_scores` | Matches player scores to the teams by name (and club, for namesakes) and saves them. A season takes either points or stats (goals, behinds, disposals, tackles, hit-outs, marks); for stats the API works out the points with that season's values, which `season_overview` lists. `dryRun` shows what would be saved. Names it can't place are reported, never guessed. |
| `set_lockouts` | Sets when teams lock for rounds: the first bounce of each round's AFL round, with its UTC offset. Ask Claude to look up the AFL fixture for the rounds `season_overview` lists. `aflRound` changes which AFL round a round matches (Opening Round, byes). |
| `update_afl_players` | Previews a whole AFL list, one player per line; `apply` saves it. |

Changes show in the audit log as made by "Claude". A locked round refuses new scores, from Claude as
from anyone, and Claude has no tool to unlock one.

## How it signs in

The site needs a sign-in for everything, which Claude can't do. So the API also accepts an **agent
token** on `/api/agent/*`, in the `x-rff-agent-token` header.

- The site stores only the token's SHA-256 hash (`RFF_AGENT_TOKEN_HASHES`), never the token.
- An agent can read every season and change scores and AFL lists. It never sees coaches' emails and
  can't link sign-ins or change settings.
- To revoke a token, remove its hash and redeploy.

## Against the live site

1. Make a token, from `api`:

   ```powershell
   dotnet run --project src/Rff.Tools -- agent-token
   ```

   It prints the token once. Keep it somewhere safe, like your password manager.
2. Add the hash to the `RFF_AGENT_TOKEN_HASHES` secret in the GitHub `production` environment
   (comma-separated if there's more than one), and run the CI workflow on `main`.
3. Install the server and get the config to paste:

   ```powershell
   ./dev.ps1 -Mcp -ApiUrl https://<site>.azurestaticapps.net
   ```

   Put your token in place of `<the token from rff agent-token>`.
   - **Claude Desktop**: Settings, Developer, Edit Config. Add the `rff` entry under
     `"mcpServers"`, then restart Claude.
   - **Claude Code**: run the `claude mcp add` line it prints.

## Against the local site

`./dev.ps1 -Mcp` installs the server for `http://localhost:4280`. It makes a local token in
`~/.rff/agent-token.json`, and `./dev.ps1` lets that token into the local API.

## Try it

Ask Claude: "What's left to enter for round 5 in 2026?", then "Here are this week's AFL scores: …
enter them for round 5. Do a dry run first."

The first call after a quiet spell can take up to a minute while the database wakes from
auto-pause. The server waits up to 100 seconds.
