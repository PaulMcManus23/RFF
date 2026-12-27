# Test coverage review

December 2026. This review covers both halves of RFF, the web app (`apps/web`) and the API (`api`). It looks for the tests most likely to catch a real bug in scoring, the ladder, finals, money, the draft, lockouts, list changes, access, saving to SQL and keeping the web and C# rules in step. Coverage numbers come first, but they aren't the goal.

RFF moved from SQL to Cosmos DB after this review, and the SQL store (`Rff.Data`) has gone. What's said about SQL below is as it was then. `Rff.Cosmos.Tests` now covers storage, on the emulator CI starts, and `CosmosSeasonStore` relies on the same contract that `UntouchedPartsTests` checks.

## Summary

The domain rules are well tested on both sides: lines are 97–98% covered. The gaps are elsewhere:

- **Rules split between web and C#:** about half the rules are tested on one side only.
- **The edges:** admin overrides, malformed requests, coach ids, and values that cross the JSON boundary.
- **Most view-model hooks.**

Reading the code turned up four bugs I'm confident of, described under [Bugs found](#bugs-found).

### Coverage measured

**Web.** Measured with `vitest run --coverage` (v8, browser mode). The report includes every `src/**/*.ts(x)`, except the files the config excludes: `components/ui`, `routes`, `test-utils` and assets.

| Area | Lines | Notes |
| --- | --- | --- |
| All of `src` | 60.9% lines, 53.4% branches, 57.4% functions | Before this review: 262 tests in 40 files |
| `lib/rff` (domain) | 98% | Branches 69–97% per file. `finals.ts` is lowest at 69%, `list-rules.ts` 73% |
| `lib/league` (gateways, hooks) | 76% | `app-gateway.ts` 0%, `preview-gateway.ts` 76% lines / 50% branches |
| `lib/auth` | 66% | `pin-provider.ts` 40%, `swa-provider.ts` 65% |
| `features/rff` (views and hooks) | 41% | Hooks with no test at all: `use-season-setup`, `use-new-season`, `use-players-admin`, `use-afl-import`, `use-activity-log`, `use-rounds-page`, `use-lists-page`, `use-all-lists`, `use-available-players` |
| `main.tsx` (the global 401 handler) | 0% | |

**C#.** Measured with `dotnet-coverage collect "dotnet test"` (Cobertura). Generated code (`obj/`) and EF migrations are left out.

| Project | Lines | Branches | Notes |
| --- | --- | --- | --- |
| Rff.Domain | 97% | 89% | |
| Rff.Application | 97% | 93% | Partial branches are in `LeagueAccess.Authorize` and in `LeagueService` rename and preview |
| Rff.Data | 96% | 98% | Only with SQL Server: I ran it in Docker with `RFF_SQL_TESTS` set. Without it the SQL tests skip and the project reads 0%. CI starts a SQL Server service, so they do run there |
| Rff.Api | 81% | 57% | `Program.cs` isn't exercised. Four endpoints' body-to-command lambdas are never called: UpdateCoach, AddCoach, SetDraftOrder and ImportPlayers |
| Rff.Import | 99% | 92% | |
| Rff.Mcp | 77% | 71% | `RffTools` lines 49–70 and 181–220 aren't reached |
| Rff.Tools | n/a | n/a | No test project |

Before this review there were 235 C# tests. The 30 that skip are 28 `WorkbookReplayTests` (four tests for each of seven exported seasons) and 2 `WorkbookRoundTripTests`. They need the real season exports, which never go in git. They aren't untested code.

### Added in this branch

All of these pass. Every repo check passes too: `tsc -b`, `lint`, `test` and `build` on the web, and `dotnet format --verify-no-changes` and `dotnet test` in C#.

- **`apps/web/src/lib/rff/finals.test.ts`.** It builds the same made-up season as C# `FinalsTests` and asserts the same figures:
  - a drawn grand final under both drawn-final rules;
  - the pool, the prize pool and the prizes;
  - score-of-the-week money and balances for all four places.

  Before this, the web had no test for the drawn-final branches of `winnerOf` (only part of one), or for the 2nd and 3rd prizes.
- **`api/tests/Rff.Application.Tests/LeagueAccessTests.cs`:**
  - every `ISeasonCommand` in the domain has an access rule that lets an admin run it, so a new command left out of the `switch` fails here instead of returning 403 in production;
  - a coach can't use `Override` on their own team or list;
  - a coach can't act for another coach, but an admin can;
  - the messages for a stranger and for a coach who isn't an admin;
  - emails match ignoring case and spaces;
  - an agent is an admin who never sees emails.
- **`api/tests/Rff.Domain.Tests/UntouchedPartsTests.cs`.** Saving scores, changing a list and locking a round hand back the untouched parts of the season as the same objects. That is the contract `SqlSeasonStore` relies on. These tests run without SQL Server, so they also catch a regression locally.

## Fixed since the review

Follow-up commits on this branch fix every bug below and add most of the ranked tests. Each rule changed on both sides, with tests on both.

| Item | What changed |
| --- | --- |
| Bug 1, test 1 | An admin override can still name a team after its lockout time, but never for a locked round or one with scores in (`whyClosed` / `LineupRules.WhyClosed`). |
| Bug 2, test 2 | New coach ids are unique across the league: `alex`, then `alex-2`, checked against every id any season has used (`people.ts` / `LeaguePeople.cs`). A name belongs to one person. Former coaches can be added back as the same person, keeping their sign-in, from the Coaches page or when starting a season (`GET /api/people`). |
| Bug 3, test 4 | Request bodies are read strictly (`ApiResults.BodyAsync`). A missing or null required field is a 400. Fields that may be null may be left out, because the API leaves nulls out of what it sends. |
| Bug 4, test 9 | The web rounds prizes in whole cents, halves away from zero, like C#'s `decimal` (`prizeFor` in `money.ts`). |
| Test 3 | `apps/web/src/test-fixtures/scoring-cases.json` holds team scoring cases that both `compute.test.ts` and `SharedScoringCasesTests.cs` check. |
| Test 5 | A rename checks every season, then saves them all or none (`ISeasonStore.SaveAllAsync`, one SQL transaction). |
| Test 6 | `fromJson` puts back a pool player's missing club, so the player matches their list entry. |
| Test 7 | Both sides refuse a lockout time without a time zone. |
| Test 10 | `use-season-setup.test.tsx`. |
| Test 11 | A list change must name a round the season has (both sides). The missing-list errors are tested. |
| Test 12 | The query client moved to `lib/league/query-client.ts`; `query-client.test.ts` covers its 401 handling and retries. |
| Test 13 | `RenameCoachAsync` requires a league member, and a new name can't be one another person in the league has. |
| Test 14 | `Money.Of` pays no prizes in a format that isn't built yet, like the web, instead of throwing. |
| `CoachIdFor` (lower priority) | Ids are made from ASCII letters and digits on both sides, so "Zoë" is `zo` everywhere. |

Still open: test 8 (zero scores and ties), test 15 (MCP tool branches) and the lower-priority gaps. Questions for the owner are at the end.

## Top tests to add, ranked

### 1. An admin override can't name a team for a locked or scored round

- **What it checks:** `submitLineup` / `SubmitLineup` with `override: true` on a round in `lockedRounds`, or on a round with a score in.
- **Why it matters:** `override` skips `isOpenForTeams` completely (`lineup-rules.ts:129`, `LineupRules.cs:136`). That check is the only one for locked and scored rounds. Naming a team writes `points: null` into every slot, so an override on a scored round wipes that coach's scores, and with them the ladder, score of the week and money.
  - The Admin UI avoids this: `teamRounds` hides those rounds. The API and Claude's MCP agent (always an admin) don't.
  - The comment above `teamRounds` says a scored round is never offered. The rule itself doesn't enforce it.
  - See bug 1.
- **Where:** `lineup-rules.test.ts` and `LineupRulesTests.cs`.
- **Sketch:**

  ```ts
  const scored = demoSeason.rounds.find((r) => hasAnyScore(r))!
  expect(() => submitLineup(demoSeason, { round: scored.round, coachId, picks, override: true }, now)).toThrow(CommandError)
  ```

- **Status:** fixed, with tests on both sides.

### 2. A new coach can't take an id that's already in use

- **What it checks:** `addCoach` / `AddCoach`, and `createSeason` / `CreateSeason` with new names, when the new name maps to an id or person id already in use.
- **Why it matters:** ids come from names (`coachIdFor`) and a rename never changes them. Rename Alex to Sam, then add a new "Alex", and the season holds two coaches with id `alex`.
  - I confirmed this with a throwaway test: the ids came out `alex,billie,casey,drew,alex`, and the second coach's empty list replaced the first's.
  - In SQL the duplicate breaks the `SeasonCoaches` key, so the API returns 500.
  - "Jo Smith" and "Jo-Smith" also collide.
  - A new coach who reuses an old coach's name gets that person's `personId`. They then share a person row, sign-in email and rename history.
- **Where:** `season-commands.test.ts` and `SeasonCommandsTests.cs`.
- **Sketch:**

  ```cs
  var setup = Setup() with { Coaches = [.. Setup().Coaches.Select(c => c.Id == "alex" ? c with { Name = "Sam" } : c)] };
  var added = new AddCoach("Alex").Apply(setup).Season;
  Assert.Equal(added.Coaches.Count, added.Coaches.DistinctBy(c => c.Id).Count());
  ```

- **Status:** fixed (see above).

### 3. One shared scoring scenario that both test suites check

- **What it checks:** a made-up season saved as one JSON file, for example `api/tests/Rff.Domain.Tests/Scenarios/scoring.json`, holding:
  - lineups that cover best-of and emergencies scoring, `EA`, DNP rulings, byes, a draw, a three-way tie for score of the week, and stats entry;
  - the expected totals, ladder and money.

  A C# test and a Vitest test read the same file (Vite can import it by relative path) and compare their results with the expected figures.
- **Why it matters:** the two sides are kept in step today by tests that copy each other's numbers ("Mirrored in…"). Parity currently depends on someone remembering to port each test. One file covering many cases would catch either side drifting from the other.
- **Where:** a new scenario file, plus `ScenarioTests.cs` and `scenario.test.ts`.
- **Sketch:** each team in the file carries `expected: { total, counts: [...] }`, and each round carries `expectedSow`. Both tests loop over the file and assert every expected value.

### 4. Malformed request bodies are 400s, not 500s

- **What it checks:** an empty `{}` body, or a body with nulls, sent to every endpoint that binds one.
- **Why it matters:** `SeasonJson.Options` doesn't respect nullable annotations or required constructor parameters, so a missing field binds as `null`. I checked this with a throwaway test:
  - `RenameCoach` with `{}` throws `NullReferenceException` (from `body.Name.Trim()`);
  - `SaveSettings` with `{}` throws `NullReferenceException` too;
  - `HandleAsync` doesn't catch either, so the Functions host returns 500;
  - AddCoach, MakePick, SaveScores and SetDraftOrder already return 400.

  It also covers the endpoint lambdas that coverage shows are never run.
- **Where:** `LeagueFunctionsTests.cs`.
- **Sketch:**

  ```cs
  [Theory, MemberData(nameof(BodyEndpoints))]
  public async Task An_empty_body_is_400(Func<LeagueFunctions, HttpRequest, Task<IActionResult>> call) =>
      Assert.Equal(400, Read(await call(functions, Request(OwnerEmail, "{}"))).Status);
  ```

- **Status:** fixed: `RespectNullableAnnotations` and `RespectRequiredConstructorParameters` apply to request bodies only, so stored seasons read as before.

### 5. A rename that conflicts partway through

- **What it checks:** `LeagueService.RenameCoachAsync` across three seasons when the second `SaveAsync` throws `ConflictException`.
- **Why it matters:** the rename is checked in every season before anything is saved, but the saves aren't atomic. A stale save after the first season leaves that season renamed and the others not. Its honour roll and records then disagree with the other seasons.

  A test pins down the behaviour that's wanted: either retry, or say which seasons were saved.
- **Where:** `LeagueServiceTests.cs`, using a store that fails on its Nth save.
- **Sketch:**

  ```cs
  var store = new FailingStore(inner, failOnSave: 2);
  await Assert.ThrowsAsync<ConflictException>(() => service.RenameCoachAsync(...));
  // then assert what is wanted: rolled back, or reported
  ```

### 6. Club-less pool players after a round trip through the API

- **What it checks:** `fromJson` on a season whose pool has a player with no club (C# `PoolPlayer.Club` is nullable), followed by `availablePlayers` and `makePick`.
- **Why it matters:** `fromJson` puts nulls back in lineups and lists but not in `season.players`.
  - `playerKey` then gives `"X|undefined"` for the pool player and `"X|null"` for the same player on a list.
  - So the web offers a player who's already taken. The API refuses them, which looks like a confusing error to the coach.
  - The web type also says `players[].club: string`, which is wrong.
- **Where:** `season-json.test.ts` and `list-rules.test.ts`.
- **Sketch:**

  ```ts
  const s = fromJson({ ...json, players: [{ player: 'Smith' }] } as never)
  expect(availablePlayers(s).some((p) => p.player === 'Smith')).toBe(false) // when Smith is on a list
  ```

- **Confidence:** medium. It depends on AFL imports keeping a listed player with no club.

### 7. Lockout times without a UTC offset

- **What it checks:** `setLockouts` / `SetLockouts` given `"2027-03-19T19:40"` (no offset), or a non-ISO string.
- **Why it matters:** the web reads a time with no offset in the browser's zone (AEDT). C# reads it in the server's zone (UTC on Azure). The same input locks teams 11 hours apart.

  The web also accepts formats like "March 19, 2027 7:40 PM" that the API rejects only at JSON binding. Lockouts decide when coaches can name teams, so the time has to be exact.
- **Where:** `fixture.test.ts` and `FixtureTests.cs`.
- **Sketch:** expect both sides to refuse a time without an offset, with the same `CommandError` message. Or, if that's the intent, expect both to read it as Melbourne time.

### 8. A team that scores zero, and ties at the top

- **What it checks:**
  - `matchResult` / `Results.Of` when one side has scores but every player was ruled DNP (total 0);
  - `scoreOfTheWeek` with a three-way tie, and with the top score coming from a bye;
  - `money` with fractional score-of-the-week shares (⅓ of $10).
- **Why it matters:**
  - `complete` requires a total above 0, so an all-DNP team leaves the match "incomplete" forever. It never counts on the ladder, and `scheduleFinals` waits on it for good. A test makes the rule explicit.
  - Three-way shares are where the web's floats and C#'s `decimal` can show different cents.
- **Where:** `compute.test.ts` and `LadderTests.cs`.

### 9. Prizes rounded the same way on both sides

- **What it checks:** `money()` with a prize pool of 90 and a split of `[0.35, 0.35, 0.3]` gives prizes of 32, 32 and 27.
- **Why it matters:** the web works out `Math.round(prizePool * p)` in floating point, so `90 * 0.35 = 31.499999…` rounds down to 31. C# uses `decimal` and `AwayFromZero` and gets 32.
  - Searching pools from 0 to 3000 against every whole-percent split found 183 combinations that differ by $1.
  - The common 60/30/10 split is never affected. 35% and 70% shares are.
- **Where:** a new `money.test.ts` (web).
- **Status:** fixed: `prizeFor` works in whole cents, and both suites check this case.

### 10. Season setup hook (`use-season-setup.ts`)

- **What it checks:**
  - the money summary and prizes as the rules are edited;
  - `splitError` and `canSave` when shares don't add to 100;
  - `slotsFrom` when position counts change;
  - `save` sending the edited settings and status, then clearing the draft and toasting;
  - the "fixed" help once a season is under way.
- **Why it matters:** this page sets every rule that scoring and money depend on, and it has no test.

  `slotsFrom` also silently swaps an `EA` slot (2020) for four positional emergencies the moment any position count changes. A test would at least record that.
- **Where:** `use-season-setup.test.tsx` with `renderWithLeague`.
- **Sketch:**

  ```ts
  const { result } = renderWithLeague(() => useSeasonSetup(), { gateway: demoGateway() })
  act(() => result.current.money.shares[0].set(50))
  expect(result.current.money.splitError).toBe('Adds up to 90%, needs 100%')
  expect(result.current.canSave).toBe(false)
  ```

### 11. List changes: eligibility from `fromRound`, and the missing-list errors

- **What it checks:**
  - a replacement player added `fromRound: 5` can't be named for round 4, and isn't carried over into round 4's default team;
  - "That coach has no list";
  - "That player is not on the list";
  - `nextRound` (tested only in C#).
- **Why it matters:** list changes decide who can play. These branches are untested on both sides.
- **Where:** `list-rules.test.ts`, `ListRulesTests.cs` and `LineupRulesTests.cs`.

### 12. Handling 401 and 409 responses

- **What it checks:**
  - the `QueryCache` / `MutationCache` `onError` in `main.tsx` calls `signInExpired` on a 401 `GatewayError` and on nothing else;
  - `useLeagueCommand` leaves the cache alone on a 409, and the calling hook toasts the conflict message.
- **Why it matters:** this is the only path that recovers a lapsed sign-in in the installed PWA, and it's at 0% coverage.
- **Where:** move the error handler out of `main.tsx` into `lib/auth/query-errors.ts` (a refactor, not a behaviour change), then test it in `query-errors.test.ts`.

### 13. Untested branches in `Authorize` and `RenameCoachAsync`

- **What it checks:** `RenameCoachAsync` called by a stranger, both when the rename changes something and when it changes nothing.
- **Why it matters:** `RenameCoachAsync` never calls `RequireMemberAsync`.
  - A stranger's rename that changes something is refused with 403.
  - A rename to the coach's current name (a no-op) returns the whole season, emails hidden, to someone who isn't in the league.
  - "No such coach" also tells them whether a coach id exists.
- **Where:** `LeagueServiceTests.cs`.
- **Sketch:**

  ```cs
  await Assert.ThrowsAsync<ForbiddenException>(() => service.RenameCoachAsync(2030, Stranger, "alex", "Alex", ct));
  ```

- **Status:** fixed.

### 14. Finals for a format that isn't built yet

- **What it checks:** `Money.Of` / `money()` and the finals page for a season whose `finalsFormat` is `top6`.
- **Why it matters:** the web returns no placings. C# `Money.Of` throws `CommandException` from `FinalsFormats.For`.
  - Today `Money.Of` only runs in tests, and the UI disables `top6`.
  - The importer or `SaveSettings` can still store `top6`, and a C# money endpoint added later would then fail.
- **Where:** `FinalsTests.cs` and `finals.test.ts`.

### 15. MCP tools that aren't tested

- **What it checks:** `RffTools` lines 49–70 (round summaries for finals weeks and byes) and 181–220 (error paths that must surface as `McpException`).
- **Why it matters:** CLAUDE.md says any other exception reaches Claude only as "an error occurred".
- **Where:** `McpToolsTests.cs` with `FakeApi`.

## Lower-priority gaps

- **Hooks with no test:**
  - `use-new-season` (returning coaches and copy rules);
  - `use-players-admin` and `use-afl-import` (preview before import);
  - `use-rounds-page`, `use-lists-page`, `use-all-lists`, `use-available-players`, `use-activity-log`.
- **Branches that coverage shows are never taken:**
  - `use-my-team`: carry-over and admin labels;
  - `use-score-entry`: stats entry, rulings and the error toast;
  - `use-coaches-admin`: the unlink/visits labels and errors.
- **Web/C# differences in messages only:**
  - undo with no picks after the draft gives "The draft isn't open." on the web and "No picks have been made yet." in C#;
  - for a round listed twice with a bad AFL round, the two sides check in a different order.
- **Fractional values:** the web accepts fractional stats, points and points per stat. C# binds them as `int` and returns 400. Nothing in the UI sends them, but the preview gateway would accept them.
- **`preview-gateway.createSeason`:** it only refuses a year that's already in memory, so it can overwrite a year from `years()` that hasn't been loaded yet. This is preview only.
- **`setDraftOrder`:** the web compares a sorted join of ids, C# uses `SequenceEqual`. They agree; a shared test would keep it that way.
- **`CoachIdFor`:** JS `\W` is ASCII-only and .NET `\W` is Unicode-aware, so "Zoë" maps to `zo-` on the web and `zoë` in C#. That only matters if both sides ever make ids for the same coach.
- **`SignIn`:** a malformed `x-ms-client-principal` header (lines 37–39) isn't tested. `SignalRLiveUpdates` error paths aren't tested either.
- **`Rff.Tools`:** no tests. `import-workbook` and `load` are covered indirectly by the importer and SQL tests.

## Bugs found

1. **Admin override bypasses locked and scored rounds** (`lineup-rules.ts:129`, `LineupRules.cs:136`). Confidence: high, from reading the code on both sides.
   - Naming a team clears its points, so an admin or agent override on a scored round deletes that coach's scores for the round.
   - The UI hides these rounds; the API and the MCP agent don't.
2. **A coach id can collide with one already in use** (`AddCoach`, `CreateSeason`, and `coachIdFor` on the web). Confidence: high. I reproduced it: a duplicate `alex` id after a rename.
   - In SQL it's a primary key violation, so a 500.
   - A new coach who reuses an old name also shares that person's `personId`.
3. **`{}` bodies return 500** on `RenameCoach` and `SaveSettings`, from a `NullReferenceException` in the command. Confidence: high. I reproduced it.
4. **Prize rounding.** The web rounds `prizePool * share` in floating point, so some pools and shares come out $1 lower than C#'s `decimal` result; for example a 90 pool at 35%. Confidence: high that the numbers differ.
   - The impact is small: the common split is unaffected, and `Money.Of` only runs in the workbook replays.
5. **Smaller issues, medium confidence:**
   - `fromJson` doesn't restore nulls on `players`, so the web treats club-less pool players as available ([test 6](#6-club-less-pool-players-after-a-round-trip-through-the-api));
   - a lockout without an offset is read in a different time zone on each side ([test 7](#7-lockout-times-without-a-utc-offset));
   - a rename across seasons isn't atomic ([test 5](#5-a-rename-that-conflicts-partway-through));
   - `RenameCoachAsync` skips the membership check ([test 13](#13-untested-branches-in-authorize-and-renamecoachasync)).

## Questions for the owner

- **A team that scores zero.** Answered: once an admin locks a round (the manual score lock), every match in it is complete, so a side on 0 has lost. Done on both sides, with tests.
- **A former coach's old id.** Answered: a returning coach keeps their old id when it's free (as built).
- **`slotsFrom` and `EA`.** Answered: intended. The league moved from one emergency, to two for any position, to one per position, and won't go back. The older rules are emergencies mode, which setup still offers; only the `EA` slots aren't built.
