# RFF

The app for our AFL fantasy league: ladder, scores, lists, teams, finals, money and history, with
admin screens for running a season. It's a PWA on Azure Static Web Apps with a C# Functions API and
an Azure Cosmos DB database.

| Folder | What's in it |
| --- | --- |
| `apps/web` | The web app: React, Vite, TanStack Router and Query, shadcn/ui, Tailwind |
| `api` | The C# side: league rules (`Rff.Domain`), API, storage (SQL and Cosmos DB), workbook importer, `rff` tool |
| `infra` | Bicep for Azure, and the deploy script the workflow runs |
| `.github/workflows` | Build, test and deploy (GitHub Actions) |
| `dev.ps1` | Run it all locally |

The repo is public, so **league data never goes in git**: coach names, emails, scores, money,
lineups and lists live in the database, and locally in `apps/web/public/data` (ignored by git).

## Run it locally

You need Node 22, the .NET 10 SDK, PowerShell 7 and Docker. To run the API as well, install
[Azure Functions Core Tools v4](https://aka.ms/func-core-tools).

```powershell
./dev.ps1 -Setup     # once
./dev.ps1 -Preview   # just the web app, in memory on the exported seasons
./dev.ps1 -Sql       # a local SQL Server in Docker
./dev.ps1 -Cosmos    # a local Cosmos DB emulator in Docker
./dev.ps1 -Seed      # import the workbooks in apps/web/public/data into it
./dev.ps1            # site and API together at http://localhost:4280
./dev.ps1 -Check     # every check the pipeline runs
./dev.ps1 -Mcp       # Claude's tools for the league (see docs/claude.md)
```

Put the season workbooks in `apps/web/public/data` as `RFF_<year>.xlsx`. If someone's name is
spelt differently between years, add `people.json` there: `{ "Spelling": "person-id" }`.

Set `POWERSHELL_TELEMETRY_OPTOUT=1` in your environment if you don't want PowerShell's startup
telemetry; the scripts opt out of .NET's.

## Deploy

See [docs/deploy.md](docs/deploy.md). To let Claude enter scores and AFL lists, see
[docs/claude.md](docs/claude.md).

Working on the code? Read [CLAUDE.md](CLAUDE.md) for the architecture and the rules.
