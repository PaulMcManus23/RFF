# RFF: working rules

RFF is an AFL fantasy league app: a PWA built with React, hosted on Azure Static Web Apps with a C# Functions API.
The web app is in `apps/web` (pnpm, Vite, TanStack Router and Query, shadcn/ui, Tailwind v4).
The C# side is in `api` (.NET 10, `Rff.slnx`): `src/Rff.Domain` holds the rules, `tests/Rff.Domain.Tests` tests them.

## Data stays out of git

The repo is public. Never commit league data: coach names, emails, scores, money, lineups or lists.
- `apps/web/public/data/` is gitignored. Real season JSON lives there only on a dev machine.
- Tests, stories and screenshots use made-up seasons: `src/test-fixtures/demo-season.ts` on the web, `TestSeason.cs` in C#.
- Workbook exports (`season-{year}.json`, `season-{year}.expected.json`) also live in `apps/web/public/data/`, as do the workbooks and `people.json` (name spellings that map to one person).
- `pnpm build:swa` (the deployed site) drops `public/data` from `dist`. Keep it that way.
  - It also builds Storybook into `dist/storybook` (served at `/storybook/`, sign-in required; admins get a link in the sidebar). Storybook uses `.storybook/vite.config.ts`, which turns off `public/`, because Storybook copies the public folder, data and all.
  - `scripts/check-no-league-data.mjs dist` ends the build and fails it if league data got in.

## Architecture (SOLID, MVVM)

- **Domain** (`src/lib/rff/`): pure functions with no React and no I/O.
  - The draft (`draft.ts`, C# `Draft/DraftRules.cs`) is derived from the lists: a coach's pick "3" is their round 3 pick.
    An admin can undo the last pick, or reset the draft (`resetDraft`): every list and named team cleared, back to setup, refused once a round has a score. It also closes an open draft with no picks (all undone).
  - The draft's spectator view (`/draft/spectate`) is for sharing in a meeting: its hook reads nothing about the signed-in person. The draft page links to it once the draft opens; before that it only says the draft hasn't opened. `staticData.fullScreen` on a route drops the sidebar and header.
  - The draft's personal view is private to a coach and starts off on every visit. Never put any of it in the season, the activity log or the spectator view.
    Before the draft opens (setup) there's no board, no drawers and no My players: `Planning` puts the players to star on the left and the wish list on the right, or a tab each below `lg`. It can't be turned off then. Opening the draft turns it off, so the board can be shared. Someone who isn't coaching sees just the players.
    It tells a coach which picks they have once the order is set (`draftOrderSet`, set by `setDraftOrder`). Every coach has a `draftPosition` from the start, so don't show one as theirs before that. Adding a coach unsets it.
    The wish list (`wish-list.ts`, C# `Jottings.cs`) has each player's note and the positions they could fill (toggle buttons, `PlayerJotting`). The API keeps it for the coach alone (`IJottings`), so it's on all their devices.
    `useJottings` shows a change at once and saves it soon after, as only the fields that changed: two devices can change the same player. `withLocalWishLists` brings over lists kept in a browser before that.
    Notes and positions are kept by player, so they follow them to My players, which counts them (`position-cover.ts`). The wish list also has S for a smokie, which My players leaves out.
    Filtering the wish list (`matchesFilter`): any of the positions chosen, and only smokies among them when S is on.
    The API still has planned positions (C# `PlannedPositions.cs`, `IPlannedPositions`), one a player and private to the coach. The web app no longer uses them.
    From when the draft opens both show in drawers (`use-drawers.ts`): a tab each, pinned left or right (remembered in the browser). Below `xl` they share one sheet.
    My players also shows the rounds AFL byes leave short at a position (`byeCover`), counting tags as `positionCover` does: a player tagged for two positions counts at both. Before there's a fixture the rounds are the AFL's (`byeRounds`), so an admin can fetch byes without one.
  - `PageShell`'s `fit` makes a page fill the window from `xl` up, so its panels scroll and not the page. `useFullScreen` lets a page hide the sidebar and header in place, keeping its state.
  - A command takes a season and input and returns a `CommandResult {season, action, detail}`.
  - It throws a `CommandError` when the input breaks a rule.
- **Nobody overwrites anybody** (`merges.ts`, C# `Merges.cs`): a save sends what it was changed from (`was`), and only what differs is saved.
  - Scores merge player by player and stat by stat, settings one by one. A team for a round and the draft order are refused if they changed since, and an undo names its pick.
  - When two people changed the same thing, the second gets a `ChangedError` (C# `ChangedException`, a 409) that says what it is now. `useLeagueCommand` refetches the season, and saving again goes over it knowingly.
  - When two saves land together, `LeagueService` runs the later one again on the season as it now is (`OnLatestAsync`), so commands must be safe to run again. One that isn't must name what it changes, as `UndoPick` and `MakePick` do.
    `CanRunAgain` lists the ones that are refused instead, such as a save from an older app that sends no `was`.
  - A new command that replaces something whole needs a `was` too. `was` stays optional in the API, since installed apps can be older than it.
- **Gateway** (`src/lib/league/gateway.ts`): `LeagueGateway` is the only way views read or change league data.
  - The preview gateway runs commands in memory.
  - The HTTP gateway will call the API.
  - The gateway, not the command, stamps the audit entry (who and when).
- **View-model hooks** (`use-*.ts` beside each feature): one hook per view.
  - It returns a `ready` discriminated union with labels, options and handlers already worked out.
  - Use `useSeason` and `useLeagueCommand` from `@/lib/league/hooks`.
  - Every save shows it's happening and that it's done: the hook exposes a pending flag (`saving`) that the view passes to the button's `loading` (its icon turns into a spinner), and it toasts success or the error. Close a dialog only once its save worked.
- **Views** (`index.tsx`, `components/*.tsx`): markup only.
  - Bind to one view-model hook.
  - No calculations, formatting, branching rules or data fetching in the view.
  - Keep components small.
- **Season in the address** (`src/lib/league/season-scope.ts`):
  - `?season=2025` names a season; links keep it (`retainSearchParams`). No `?season` means the current season: the one in season or finals, else the newest, so a season being set up takes over once the last is complete (`currentSeason` in `src/lib/rff/seasons.ts`).
  - `/` is only where the app opens (`features/rff/home`): it goes on to the draft while the season shown is in setup or drafting, the current round (`/rounds`) while it's in season or finals, else the ladder. Link to `/ladder` for the ladder.
  - The current round (`currentRound` in `fixture.ts`) is the last to start, until an admin locks it, then the next. `/rounds` opens on it when the address has no `?round`.
  - Pages that can be linked to for a round or coach read them from the address: `/rounds?round=5`, `/scores?round=5`, `/my-team?coach=alex&round=5` (another coach only for an admin). A page with unsaved edits sets `remountDeps` on its route, so edits never carry over to another round or season.
  - My team steps a coach through every open round, future ones too (`teamRounds`). Going to another round, coach or season with unsaved picks asks first (`useBlocker`); it never blocks leaving the page, or an expired sign-in couldn't redirect.
  - Read the season through `useSeason()` (no year) and roles through `useSeasonRole()`. Never read `session.coachId` or `session.isAdmin` directly: roles are per season (`/api/me`).
  - A league, if one is added, goes beside the season in the address and in this one module, so existing links keep working.
- **Player scores**: a season takes points or stats (`settings.scoreEntry`; strategies `scoreEntries` in `stat-scoring.ts`, `ScoreEntries` in C#).
  - With stats, a slot keeps its `stats` and the command works out `points` from `settings.statPoints` (what each stat is worth at each position). Everything else scores on `points`.
  - Player scoring (`scoreEntry`, `statPoints`) is fixed once a season is under way (`scoringFixed`), so every round scores the same way. Workbook seasons take points.
- **Fixtures** (`fixture.ts`, C# `Fixtures/Fixtures.cs`): a season started in the app has no rounds until an admin makes the fixture (Admin, Fixture).
  - `makeFixture` builds a round robin (circle method, same draw on both sides) and only works before the season starts (`fixtureFixed`: under way with rounds). A season can't start without one.
  - `scheduleFinals` adds the next finals week from the finals format (`finals.ts`, C# `Finals/Finals.cs`) once every regular game, or the week before, has a result. The first one moves the season to finals.
  - A match is complete once every side has a score, or once an admin locks its round (`lockedRounds`, Enter scores): a locked round's scores are final, so a side on 0 has lost. Read results through `resultOf(season, match)` (C# `Results.Of(season, match)`), which knows the lock; bare `matchResult` doesn't.
  - A bye is a match with no away side (`away: null`, C# `Match.IsBye`). It counts as a game, earns `pointsBye`, and its score counts for points for and score of the week.
    `makeFixture` draws them for an odd number of coaches: an empty place in the circle, so one bye each per cycle, listed last in the round.
  - Slot `EA` is an emergency for any position (2020 only). It works in emergencies mode and never counts under best-of.
    The emergency rules changed over the years: one emergency, then two for any position, now one per position. The older rules scored in emergencies mode (a starter who didn't play is replaced by the emergency); the importer picks the mode that matches each workbook. Season setup offers both modes but only builds one emergency per position (`slotsFrom`): the league won't go back to `EA` slots.
  - Each round has an AFL round (`aflRound`, its own number when left out) and a lockout (`locksAt`, the AFL round's first bounce), set by `setLockouts` on the Fixture page or Claude's `set_lockouts`.
  - Teams lock at `locksAt` (`isOpenForTeams(season, round, now)`). An admin's `override` gets past the lockout time, never into a locked round or one with scores in (`whyClosed`: naming a team would clear its scores).
  - AFL byes (`afl-rounds.ts`, C# `AflByes.cs`): `season.aflByes` lists the clubs with a bye by AFL round, not the league's, so changing a round's `aflRound` brings its byes with it. "A bye" alone means the league's own (a match with no away side).
    An admin fetches them (Fixture page, `PUT afl-byes`, `IAflFixture`), and `submitLineup` then refuses a player whose club has one, even with an override. Without them nothing is refused. They're kept on `SeasonItem`.
    A team that carries over keeps its players with a bye: they just don't play, and are back next round. Never blank them there, or they'd be lost from every later round.
  - A lockout time must say its time zone (`Z` or `+11:00`); both sides refuse one without.
  - Rules that need the time are handed it, never read the clock: on the web the gateway passes `now`, in C# `SeasonCommandRunner` gives an `IClockedSeasonCommand` the time it stamps in the log. Views use `useNow()`.
- **Coaches**: each season keeps its own copy of a coach (`personId` ties them together). Adding and removing (`removeCoach`, which clears a fixture already made) only work in setup.
  - Ids come from names but never change, so a new coach's id is unique across the league (`alex`, then `alex-2`): `people.ts` / C# `LeaguePeople.cs` check every coach and person id any season has used. No GUIDs: ids are readable and existing data keeps its ids.
  - A name belongs to one person in the league. Someone who has coached before comes back as a former coach (`addCoach` with a `personId`, or `formerPersonIds` in `createSeason`): same person, their last coach id if it's free, their sign-in carried over. The list comes from `GET /api/people` (`usePeople`).
  - A rename (`renameCoach`) is the one change across seasons: the gateway (C# `LeagueService.RenameCoachAsync`) runs it on every season, checking every season before saving any, and saves the ones it `renameTouches` all together or none (`ISeasonStore.SaveAllAsync`). Only league members can rename. The honour roll and records keep names as text, so it renames them there too, with every name the person has had.
- **Claiming a coach** (`coach-claims.ts`, C# `CoachClaims.cs`): someone signed in without a coach picks their name on `/claim` (`features/auth/claim`), which links their sign-in and lets them in.
  - Anyone with a Microsoft account can do it (the league's choice, for easy joining), so a claim must never reach an admin: `unclaimedCoaches` leaves out anyone who's an admin, or has a sign-in, in any season.
  - `GET /api/unclaimed-coaches` and the claim are the only calls that work without being in the league. Never add more to what they show.
  - An admin can link, change or reset a sign-in (Admin, Coaches). A reset (`resetSignIn`) is the only thing that clears a person's email: saving a coach without one otherwise keeps it.
  - A provider's `restore` throws `NotLinkedError` for someone without a coach. `refreshSession` then drops the saved session and opens `/claim`, so a reset person isn't stuck on errors.
    Claiming (`useClaimCoach`) also forgets every refused query: the list of seasons doesn't ask again by itself after an error (`retryOnMount: false`).
- **AFL player ids** (`aflId` on the season's pool, `PoolPlayer`): the number in an afl.com.au profile's address. Only the pool has it; `profileUrls(season)` (`afl-profile.ts`) looks a player up by name and club, and `PlayerName` shows the link.
  - Admin, AFL players, "Fetch from the AFL" gets them: `IAflSquads` (`AflSquads` in `Rff.Api`) reads the feed behind afl.com.au. The feed is undocumented and refuses other sites' browsers, so only the API calls it; pasting a list must keep working. It refuses incomplete lists, since an import replaces the pool.
  - An import (`matchPool`, C# `AflImport.Match`) matches by name and club, then AFL id, then trade, then spelling (Cam, Cameron). The league's spelling always stays: lists and teams go by it.
  - Made-up seasons use made-up ids from 90,000,000.
- **Player stats** (`PlayerStatsService`): what every AFL player did each AFL round, named or not. They belong to the AFL's year, not a league season, and loading them never changes scores.
  - Admin, AFL players, "Player stats" loads them, one round a request (a season would outlast a request). Loading a round again replaces it, since the AFL corrects stats. Whoever may enter scores may load them.
  - `AflStats` (`Rff.Api`) reads finished home and away matches only, through `AflFeed`. The AFL's finals are never kept: the league doesn't need them.
  - A club can play twice in a round (Gold Coast and Essendon, 2025's round 24), so a player's games are kept by match. Match players to the pool on `aflId`, not name: the spellings differ.
  - The AFL's round numbers start at 0 (Opening Round); a league round's is `aflRoundOf`.
- **Scores from the AFL** (`lib/rff/afl-scores.ts`, Enter scores): "Fetch AFL stats" loads the round's stats and fills blank scores as unsaved edits. A score already there stays, with the AFL's beside it and a Use button. Only a coach's save changes a score, through `saveScores`.
  - Someone who didn't play stays blank, which already counts as not playing. A locked round only compares.
  - A DNP ruling is rarely needed: it's in the menu on a player's name (admins), and shows only where it's been made.
- **Player form** (`features/rff/form`): points a game at every position, on the draft's player panel, the Available tab and a coach's list.
  - The API adds up stats (`PlayerForm.Of`, `GET player-form`); the web app turns them into points with the season's `statPoints` (`lib/rff/player-form.ts`). Only games played count. It's last year's stats until this season has a round loaded. A player's season also compares with the year before that, when it's loaded.
  - My team shows it too, in each slot's list of players: points a game at that slot's position, best first (`use-figures.ts`, shared with `usePlayerForm`). Unlike the draft, it only ever shows this season's: nothing until a round of stats is loaded.
  - The fewest games to be ranked is each coach's choice, kept in their browser (`form-store.ts`). Players under it still show, sorted below the rest.
- Rule variants are strategy maps, for example `scorers: Record<TeamScoring, LineupScorer>`, not `if` chains.
- Rules are per-season settings (`season.settings`). Never hard-code them.

### C# domain (`api/src/Rff.Domain`)

- The same rules as `src/lib/rff/`. Change both together, and port the tests.
- Records are immutable. A season change is an `ISeasonCommand` whose `Apply` returns a `CommandResult` or throws a `CommandException`.
- `SeasonCommandRunner.Run` stamps the audit entry. The API passes in the user and the time.
- Variants are strategies: `ILineupScorer` (via `LineupScorers.For`) and `IFinalsFormat` (via `FinalsFormats.For`).
- `SeasonJson.Options` reads and writes the web app's JSON (camelCase, kebab-case enums). Keep `types.ts` and `Model.cs` in step.
  - Reads ignore case, so a wrong spelling still round-trips. Assert the spellings the web app expects in `SeasonJsonTests`.
  - Computed properties on records need `[JsonIgnore]`.

### C# layers (`api/src`)

- `Rff.Application`: `LeagueService` is the API's one entry point. `LeagueAccess` says who may run which command. `ISeasonStore` is the storage port.
- Storage is Cosmos DB (`Rff.Cosmos`).
  - `LeagueStorage` sets it up from its connection string, and refuses to start without one. `League:InMemory` is for offline use only.
  - `HeadsAsync` reads every season's status and coaches cheaply. Use it, not every season in full, for anything asked often.
  - `ILeagueBackups` copies the whole league out and in. Something new to store goes in `LeagueBackup` too, or a restore loses it.
- `Rff.Cosmos`: one container, partition key `/pk` (`Items.cs`). Everything saved together shares a partition, since a transaction covers only one.
  - A season is a small item every save rewrites, plus `rounds`, `lists`, `players` and `log` items, written only when replaced.
  - A season's version is its etag and the `people` item's: sign-ins are shared by every season, so a save that changes coaches fails if either has changed.
  - A save rewrites only the parts a command replaced (reference equality), so commands must keep untouched parts as the same objects.
  - Change an item only through `ChangeAsync` or a batch with `IfStill`. A plain upsert can overwrite someone.
  - Only `/pk` and `/type` are indexed, in both `CosmosServices.cs` and `main.bicep`. The emulator doesn't measure request units: check new queries on the real account.
- `Rff.Api`: Functions (.NET isolated) for Static Web Apps. Endpoints stay thin: read the caller (`ISignIn`), bind the body to a domain command, call `LeagueService`.
  - `ApiResults.BodyAsync` reads bodies strictly: a missing or null required field is a 400. Give a nullable constructor parameter a `= null` default, since the API leaves nulls out of what it sends and the web app may send them back that way.
- `Rff.Import`: reads a season workbook (`WorkbookImport.Read`). Layout positions live there.
- `Rff.Tools` (`rff`): `import-workbook`, `load`, `backup`, `restore`, `compare`, `cosmos-setup`, `agent-token`. The connection string comes from `RFF_COSMOS`.
  - A backup has emails and private notes. `rff` won't write one inside the repo; keep it that way.
- `Rff.Mcp` (`rff-mcp`): a stdio MCP server for Claude that calls the API's `agent/*` routes with an agent token (`docs/claude.md`).
  - Agent routes sign in with `AgentTokenSignIn` (hashes in `League:AgentTokenHashes`); an agent is an admin that never sees emails.
  - A tool's errors must be `McpException`s (`RffApiException` is one), or Claude sees only "an error occurred".

The finals `BracketGame` still scores in the component. Move that into a hook when you touch it.
Which scores count looks the same on every page: `components/counting.ts` and `CountingBadge`/`CountingKey` (Rounds, Ladder, Finals, Enter scores).
Money and labels are formatted in hooks with `features/rff/format.ts` (`aud`, `ordinal`, `percent`).
Text for the league's WhatsApp chat comes from `lib/rff/share-text.ts` (`*bold*`, and a ``` block keeps the ladder's columns lined up); a page's "Copy for chat" calls `copyText` (`lib/use-copy-text.ts`).

## Tests

- Test domain modules with plain Vitest tests (`*.test.ts`).
- Team scoring cases both sides must agree on go in `src/test-fixtures/scoring-cases.json`, checked by `compute.test.ts` and C# `SharedScoringCasesTests`.
- Test view-model hooks with `renderWithLeague` from `src/test-utils/league.tsx`. `renderViewWithLeague` is the same around a view, for what depends on layout (import `@/styles/index.css` and set `page.viewport`). Pass a demo gateway, and an `address` for a hook that reads one.
- Tests and screenshots use the preinstalled Chromium:
  ```sh
  CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test
  CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm screenshots
  ```
- Before you edit, run `git fetch` and bring `main` up to date (`git pull --ff-only`): cloud sessions push to it too, so a checkout can be days behind.
- Before you push, run `pnpm exec tsc -b`, `pnpm lint`, `pnpm test` and `pnpm build`. All must pass.
- C#: from `api`, run `dotnet format --verify-no-changes` and `dotnet test`. Warnings are errors.
  - Set `DOTNET_CLI_TELEMETRY_OPTOUT=1` and `TESTINGPLATFORM_TELEMETRY_OPTOUT=1`.
  - `WorkbookReplayTests` replays each exported season against the workbook's own figures. It skips when the export isn't there (CI, and anyone without the data). Point `RFF_DATA_DIR` elsewhere if needed.
  - `Rff.Cosmos.Tests` run on the Cosmos DB emulator named by `RFF_COSMOS_TESTS` (`./dev.ps1 -Cosmos` starts it). They skip when it isn't set. Each test class makes and drops its own database.
  - Importer tests build a made-up workbook in code (`TestWorkbook.cs`). Never commit a real workbook.
- Each new page or dialog gets a story in its page's own file (`features/rff/scores/scores.stories.tsx`), with `...pageStories` in its meta.
  - Titles are folders that follow the app's menu (`Season/Enter scores`, `Admin/Coaches`). A new folder or page goes in `storySorts` in `.storybook/main.ts` too.
  - Give dialog stories an id ending in `-dialog` so the screenshot script waits for the dialog to open. Menu stories (a menu, or a select's list) end in `-menu`.
  - `parameters.years` lists seasons in the switcher; `parameters.chosen` shows one as if picked.

## Platform

- Hosting: Azure Static Web Apps Free, with managed C# .NET isolated Functions.
- Address: `rff.bypmac.dev` (DNS at Cloudflare, DNS only), set by the GitHub variable `RFF_CUSTOM_DOMAIN`. The `azurestaticapps.net` address works too, so SignalR's allowed origins need both.
- Who opens the app: `IVisitLog` (`CosmosVisitLog`), noted when the app asks `/api/me`; admins see it on the Coaches page.
- Errors and slow requests: Application Insights, through the Functions host (daily cap in `infra/main.bicep`). Never log an email or a coach's name.
- Database: Cosmos DB free tier. Don't move to Azure SQL's free offer: its monthly allowance ran out in 5 days (December 2026) and took RFF down.
- Live updates: Azure SignalR Service Free, Serverless mode (managed Functions have no SignalR bindings).
  - `ILiveUpdates` is the port; `SignalRLiveUpdates` negotiates and broadcasts over REST. Without `ConnectionStrings:SignalR` it's off.
  - The only message is `seasonChanged(year)`; apps refetch that season (`useLiveUpdates`). Never push season data over SignalR.
  - Live updates are best effort: a page that must stay current (the draft) passes `pollWhenNotLive` to `useSeason`.
- No Aspire.
  - Local dev: `dev.ps1` (the Cosmos DB emulator in Docker, SWA CLI, Functions Core Tools). `./dev.ps1 -Check` runs what CI runs.
  - Production infra: `infra/main.bicep`, deployed by `infra/deploy.ps1`. Check it with `bicep build infra/main.bicep` (no warnings).
  - Deploying is documented in `docs/deploy.md`. Keep it in step with the pipeline and the Bicep.
- Scripts are PowerShell. CI and deploys run in GitHub Actions (`.github/workflows/ci.yml`), not Azure DevOps.
  - Azure sign-in is OIDC (`azure/login`); secrets live in the GitHub `production` environment, never in git.
  - Static Web Apps preview environments are off: they would share the one database.
- This is a personal project, not an Altus one: organisation policy (Azure DevOps work items, `AB#` links, Aspire) doesn't apply. No work-item links in PRs.
- Auth is pluggable (OIDC preferred). Sign-in is required for every page.
  - A 401 from the API means the sign-in has gone: `signInExpired` (`lib/auth/expiry.ts`) renews it through the provider's `renew` (a redirect to Microsoft and back to the same page).
    It opens the sign-in page instead when a renewal was tried in the last 5 minutes, or someone signed out (in any tab). `refreshSession` does the same when a provider with `knowsWhenSignedOut` restores nobody.
    While it's being renewed a query isn't an error: `createQueryClient`'s `retry` keeps it loading until the browser leaves the page. So don't give a query its own `retry`. A save still fails, since the page comes back without it.
  - The installed PWA has no browser reload: the header's refresh button and a failed page's Try again use `useRefreshData`.
- Cold starts: API calls go through `trackedFetch`; one running past `SLOW_AFTER_MS` (10 s) shows the "Waking up RFF…" toast until it settles or someone dismisses it.
  A page-wide spinner (`LoadingNotice`: opening the app, checking the sign-in) says it itself instead, and the toast stays away.
