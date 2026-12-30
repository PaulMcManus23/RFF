# Deploying RFF

Everything RFF uses runs on free tiers:

| Piece | Azure service | Cost |
| --- | --- | --- |
| Site, sign-in, API | Static Web Apps **Free** (managed .NET 10 isolated Functions) | Free |
| Database | Azure Cosmos DB **free tier** (1,000 request units a second, 25 GB) | Free |
| Live updates (draft picks, scores) | Azure SignalR Service **Free** in Serverless mode (20 connections, 20,000 messages a day) | Free |
| API requests and errors | Application Insights, 0.1 GB a day cap | Free up to 5 GB a month for each billing account |

The GitHub workflow (`.github/workflows/ci.yml`) builds, tests and deploys every push to `main`.
Pull requests don't run it; start it by hand (Actions, CI, Run workflow) to check a branch.
Deploying runs `infra/deploy.ps1`, which:

1. deploys `infra/main.bicep` (the Static Web App, the Cosmos DB account, the free SignalR Service
   and Application Insights),
2. hands the site and the prebuilt API to the Static Web Apps deploy action.

## One-off setup

1. **Resource group.** `az group create -n rff -l australiaeast`. The database goes in the group's
   region; the Static Web App goes in `eastasia` (the nearest region it offers).
   Register the database's provider once: `az provider register -n Microsoft.DocumentDB`. A
   subscription gets one Cosmos DB free tier, and it can only be chosen when the account is made.
2. **Azure sign-in for GitHub** (OIDC: no Azure secret is stored in GitHub).
   - Create an Entra app registration, and give it **Contributor** on the resource group.
   - Add a federated credential to it (Certificates & secrets, Federated credentials, **Other
     issuer**), issuer `https://token.actions.githubusercontent.com`, audience
     `api://AzureADTokenExchange`, and this subject:

     ```text
     repo:<owner>@<owner-id>/RFF@<repo-id>:environment:production
     ```

     GitHub puts the owner's and repo's numeric IDs in the subject, so the portal's "GitHub
     Actions" template (`repo:<owner>/RFF:...`) doesn't match and sign-in fails with
     `AADSTS700213: No matching federated identity record`. Get the IDs with
     `gh api repos/<owner>/RFF --jq '"\(.owner.id) \(.id)"'`. If a deploy still fails with
     AADSTS700213, the error message quotes the subject GitHub sent: use that.
3. **GitHub environment** `production` (repo Settings, Environments). Add required reviewers if you
   want to approve each deploy, and limit deployment branches to `main`.

   Variables:
   - `AZURE_CLIENT_ID`: the app registration's client ID.
   - `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`.
   - `RFF_RESOURCE_GROUP`: `rff`, or your group's name.
   - `RFF_CUSTOM_DOMAIN` (optional): the site's own domain. See
     [A domain of your own](#a-domain-of-your-own).

   Secrets:
   - `RFF_ADMIN_EMAILS`: comma-separated sign-ins that are admins in every season. You need one to
     make the first coaches admins and link their sign-ins (nobody can claim an admin).
   - `RFF_LIVE_UPDATES` (optional): `false` to skip the SignalR Service (see below).
   - `RFF_AGENT_TOKEN_HASHES` (optional): comma-separated token hashes for Claude's MCP server.
     See [docs/claude.md](claude.md).
4. **First deploy.** Push to `main`, or run the CI workflow by hand (Actions, CI, Run workflow, on
   `main`).

## A domain of your own

RFF is at `rff.bypmac.dev`, with its DNS at Cloudflare. The `azurestaticapps.net` address still works.
The Free plan allows two custom domains, and Azure makes and renews the certificate.

1. Add a DNS record: type `CNAME`, name `rff`, target the site's `azurestaticapps.net` address. In
   Cloudflare set it to **DNS only** (grey cloud). Proxied hides the CNAME, so Azure can't check it.
2. Set the variable `RFF_CUSTOM_DOMAIN` in the `production` environment, and run the CI workflow.
   That adds the domain to the site, and lets browsers there connect to SignalR.

Add the record first, and keep it: a deploy fails if Azure can't find it.

- **Sign-in** needs no change: Static Web Apps' built-in Microsoft sign-in works at any of the site's addresses.
- **Each address is its own app to a browser.** People sign in again at the new one, and reinstall the
  app from there. What's kept in the browser (such as pinned drawers) starts afresh.
- **Clearing the variable doesn't remove the domain.** Use `az staticwebapp hostname delete`, then delete
  the DNS record.

## Load the history

Every past season is loaded, so this is only for starting again. From `api` on your machine, signed in
with `az login`:

```powershell
dotnet run --project src/Rff.Tools -- import-workbook ../apps/web/public/data/RFF_2025.xlsx --year 2025 --people ../apps/web/public/data/people.json --out ../apps/web/public/data
$env:RFF_COSMOS = az cosmosdb keys list -g rff -n <cosmos-account> --type connection-strings --query 'connectionStrings[0].connectionString' -o tsv
dotnet run --project src/Rff.Tools -- load ../apps/web/public/data/season-2025.json ../apps/web/public/data/season-2026.json
```

`load` refuses a year that's already there. `--replace` saves over it, and keeps its coaches' sign-ins
and draft notes.

`import-workbook` prints anything that didn't add up (scores that only one scoring rule explains,
or Ladder and Results sheets that disagree). New seasons after that start in the app (Admin, New
season), not from a spreadsheet.

## Back up and restore

From `api`, with `RFF_COSMOS` set as in [Load the history](#load-the-history):

```powershell
dotnet run --project src/Rff.Tools -- backup ~/.rff/league.json
dotnet run --project src/Rff.Tools -- compare ~/.rff/league.json   # what has changed since
dotnet run --project src/Rff.Tools -- restore ~/.rff/league.json   # into an empty database
```

`restore` reads everything back and says what differs. It refuses a database that has a league in it;
`--replace` deletes everything there first. The file has emails and private notes: `rff` won't write it
inside the repo. Delete it when you're done.

Planned positions aren't copied: the wish list replaced them, and the web app no longer asks.

## Sign-in

Static Web Apps Free signs people in with Microsoft. GitHub sign-in is blocked in
`staticwebapp.config.json`, so it's one identity per person. The API gets the sign-in from SWA
and maps it to a coach. The first time, the person picks their name from the coaches nobody signs in
as yet, and they're in. An admin can also link a sign-in, change it or reset it on the Coaches admin
page. After a reset the coach can be claimed again.

**Anyone with a Microsoft account who finds the site can claim a coach**, and sees the unclaimed names.
The league chose that over an invite link or an admin's approval, to make joining easy. What limits it:

- Only coaches in the latest season, or one still going, can be claimed, and only while they have no
  sign-in. Once everyone has claimed theirs there's nothing left to claim.
- Nobody can claim an admin (of any season): an admin links those.
- Each claim is in the activity log, and the Coaches page shows the email. If a stranger got in, use
  Change sign-in to put the right email on. A reset would let them claim again.

Static Web Apps only lets signed-in people call `/api/*`, and the API also checks that the sign-in
belongs to a coach (except to list and claim the unclaimed ones). Custom OpenID Connect providers (Google, for example) need the Standard plan;
the web app's auth is pluggable for when that's wanted.

Static Web Apps ends its sign-in after some hours, and the length can't be set. The app then goes
to Microsoft and back by itself. People only see a sign-in page if Microsoft has forgotten them too
(choosing "Stay signed in" there helps), if they have several Microsoft accounts to pick from, or
if they signed out.

## Things to know

- **Why not Azure SQL's free offer.** It bills its 100,000 vCore-seconds for as long as the
  database is awake, which lasted 5 days in December 2026. It then paused RFF until the next month.
- **Cold starts.** The first request after a quiet spell waits while the API starts.
- **Storybook ships with the site**, at `/storybook/`, for anyone signed in. `pnpm build:swa`
  builds it into `dist/storybook` from the made-up demo seasons, then
  `scripts/check-no-league-data.mjs` fails the build if `dist` holds any league data (a `data`
  folder, a workbook, `people.json` or a season export).
- **Who has opened the app** is on the Coaches admin page: each coach's last visit and how many, and
  sign-ins that aren't linked to a coach (kept for 30 days, at most 100). Opening the app again within 30 minutes is the same visit.
- **Errors and slow requests** are in Application Insights (`rff-insights-…` in the portal, under
  Failures and Performance). It never gets sign-in emails: don't put them in log messages. A new
  subscription needs its providers registered once: `az provider register -n Microsoft.Insights`
  and `az provider register -n Microsoft.OperationalInsights`.
- **Preview environments are off**, because they'd share the one database. Deploy from `main`.
- **Backups**: Cosmos DB keeps 7 days of point-in-time restore. A restore goes into a new account and
  costs a little. `rff backup` makes a copy of your own, which is the only way back further than that:
  see [Back up and restore](#back-up-and-restore).
- **No storage, no start.** Without a connection string the API refuses to start, rather than show an
  empty league and lose what's saved in it.
- **One free SignalR per subscription.** Azure allows only one Free SignalR Service in a
  subscription. If yours already has one, add the secret `RFF_LIVE_UPDATES` = `false` to the `production` environment;
  the app then polls every few seconds on the draft page instead.
- **How live updates work.** Managed Functions only take HTTP, so there are no SignalR bindings.
  The app asks `/api/live/negotiate` for a token and connects to SignalR directly; after each saved
  change the API sends `seasonChanged` with the year over SignalR's REST API, and every open app
  fetches that season again. If SignalR is down or missing, nothing breaks: the app polls.
