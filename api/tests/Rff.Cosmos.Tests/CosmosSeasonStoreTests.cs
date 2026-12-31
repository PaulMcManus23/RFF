using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Fixtures;
using Rff.Domain.Lists;
using Rff.Domain.Lineups;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

public class CosmosSeasonStoreTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static readonly DateTimeOffset At = new(2030, 4, 1, 19, 30, 0, TimeSpan.FromHours(10));
    private static int nextYear = 3000;
    private readonly CosmosSeasonStore store = database.Store;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>The test season under a year no other test uses, with a sign-in linked.</summary>
    private static Season Fresh()
    {
        var season = TestSeason.Build();
        return season with
        {
            Year = Interlocked.Increment(ref nextYear),
            Coaches = [season.Coaches[0] with { Email = $"alex{nextYear}@example.com", IsAdmin = true }, .. season.Coaches.Skip(1)],
            Audit = [new AuditEntry(At, "Alex", AuditAction.Settings, "Season created")],
        };
    }

    [Fact]
    public async Task A_season_reads_back_as_it_was_added()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = Fresh();

        var added = await store.AddAsync(season, Token);
        var read = await store.GetAsync(season.Year, Token);

        Assert.NotNull(read);
        SameSeason.Equal(season, read.Season);
        Assert.Equal(added.Version, read.Version);
        Assert.Contains(season.Year, await store.YearsAsync(Token));
    }

    [Fact]
    public async Task A_bye_reads_back_with_no_away_side()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = Fresh();
        var bye = new Match("alex", null, [new Slot(SlotCode.F, "Sam Solo", "MEL", 12), new Slot(SlotCode.EA, "Any One", "COL", null)], []);
        season = season with { Rounds = [.. season.Rounds, new Round(9, Stage.Regular, "Round 9", [bye])] };

        await store.AddAsync(season, Token);
        var read = await store.GetAsync(season.Year, Token);

        Assert.NotNull(read);
        SameSeason.Equal(season, read.Season);
        Assert.True(read.Season.Rounds[^1].Matches[0].IsBye);
    }

    [Fact]
    public async Task A_missing_year_reads_as_null()
    {
        CosmosDatabase.SkipWithoutEmulator();
        Assert.Null(await store.GetAsync(1800, Token));
    }

    [Fact]
    public async Task Adding_a_year_twice_conflicts()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = Fresh();
        await store.AddAsync(season, Token);

        await Assert.ThrowsAsync<ConflictException>(() => store.AddAsync(season, Token));
    }

    [Fact]
    public async Task Saving_scores_and_an_audit_entry()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh(), Token);
        var updated = SeasonCommandRunner.Run(
            stored.Season,
            new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 140 }, new ScoreEdit(1, MatchSide.Away, 2) { Dnp = true }]),
            "Billie",
            At.AddDays(1));

        var saved = await store.SaveAsync(stored, updated, Token);
        var read = await store.GetAsync(updated.Year, Token);

        Assert.NotEqual(stored.Version, saved.Version);
        Assert.Equal(saved.Version, read!.Version);
        SameSeason.Equal(updated, read.Season);
        Assert.Equal(2, read.Season.Audit.Count);
        Assert.Equal("Billie", read.Season.Audit[0].By);
    }

    [Fact]
    public async Task Stats_are_stored_with_the_points_worked_out_from_them()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh() with { Settings = CreateSeason.DefaultSettings, LockedRounds = [] }, Token);
        var updated = SeasonCommandRunner.Run(
            stored.Season,
            new SaveScores(3, [
                new ScoreEdit(0, MatchSide.Home, 0) { Stats = new Dictionary<Stat, int> { [Stat.Goals] = 4, [Stat.Behinds] = 0 } },
                new ScoreEdit(0, MatchSide.Home, 7) { Stats = new Dictionary<Stat, int> { [Stat.Hitouts] = 25, [Stat.Marks] = 3 } },
            ]),
            "Billie",
            At.AddDays(1));

        await store.SaveAsync(stored, updated, Token);
        var read = await store.GetAsync(updated.Year, Token);

        SameSeason.Equal(updated, read!.Season);
        Assert.Equal(31, read.Season.Rounds.First(r => r.Number == 3).Matches[0].HomeLineup[7].Points);
    }

    [Fact]
    public async Task Every_part_of_a_season_can_change_in_one_save()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh(), Token);
        var season = stored.Season;
        var updated = season with
        {
            Status = SeasonStatus.Finals,
            LockedRounds = [1, 2],
            Settings = season.Settings with { TeamScoring = TeamScoring.BestOf, SowAmount = 7.5m },
            Coaches = [.. season.Coaches.Select(c => c with { Owed = 12.5m, Paid = true })],
            Players = [.. season.Players.Skip(1), new PoolPlayer("New Player", null) { AflId = 7 }],
            Lists = season.Lists.ToDictionary(l => l.Key, l => (IReadOnlyList<ListEntry>)[.. l.Value.Take(3)]),
            Rounds = [.. season.Rounds.Skip(1), new Round(9, Stage.Finals1, "Semi", [TestSeason.Game("alex", 10, "casey", 9)])],
            HonourRoll = [new HonourRollEntry(2029, "Alex", null)],
            Records = [new RecordScore("Round 2", 2029, "Drew", 1001)],
            Audit = [],
        };

        await store.SaveAsync(stored, updated, Token);

        SameSeason.Equal(updated, (await store.GetAsync(updated.Year, Token))!.Season);
    }

    [Fact]
    public async Task A_draft_is_stored_pick_by_pick()
    {
        CosmosDatabase.SkipWithoutEmulator();
        // Sign-ins belong to the person, across seasons, so link one as the other tests do.
        var setup = TestSeason.Setup(2) with { Year = Interlocked.Increment(ref nextYear) };
        setup = setup with { Coaches = [setup.Coaches[0] with { Email = $"alex{setup.Year}@example.com" }, .. setup.Coaches.Skip(1)] };
        var stored = await store.AddAsync(setup, Token);

        async Task<StoredSeason> RunAsync(ISeasonCommand command) =>
            await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, command, "Alex", At), Token);

        stored = await RunAsync(new OpenDraft());
        for (var i = 0; i < 8; i++)
        {
            stored = await RunAsync(new MakePick(DraftRules.State(stored.Season).Next!.CoachId, ListRules.AvailablePlayers(stored.Season)[0]));
        }

        stored = await RunAsync(new UndoPick());

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.Equal(SeasonStatus.Drafting, read.Status);
        Assert.Equal(7, DraftRules.State(read).Picks.Count);
        Assert.Equal(AuditAction.Draft, read.Audit[0].Action);

        stored = await RunAsync(new ResetDraft());
        read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.Equal(SeasonStatus.Setup, read.Status);
        Assert.Empty(DraftRules.State(read).Picks);
    }

    [Fact]
    public async Task A_fixture_and_its_lockouts_are_stored_and_can_be_remade()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var setup = TestSeason.Setup(2) with { Year = Interlocked.Increment(ref nextYear) };
        setup = setup with { Coaches = [setup.Coaches[0] with { Email = $"alex{setup.Year}@example.com" }, .. setup.Coaches.Skip(1)] };
        var stored = await store.AddAsync(setup, Token);

        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new MakeFixture(6), "Alex", At), Token);
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new MakeFixture(3), "Alex", At), Token);
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetLockouts([new Lockout(2, 3, At)]), "Alex", At), Token);

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.Equal(3, read.Rounds.Count);
        Assert.Equal((3, At), (read.Rounds[1].AflRound, read.Rounds[1].LocksAt));
        Assert.Null(read.Rounds[0].LocksAt);
        Assert.Equal(AuditAction.Fixture, read.Audit[0].Action);
    }

    [Fact]
    public async Task AFL_byes_are_stored_and_outlast_other_saves()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh(), Token);
        Assert.Null((await store.GetAsync(stored.Season.Year, Token))!.Season.AflByes);

        var byes = new Dictionary<int, IReadOnlyList<string>> { [0] = ["GEE"], [11] = ["ADE", "BRI"] };
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetAflByes(byes), "Alex", At), Token);
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetRoundLock(2, true), "Alex", At), Token);

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.Equal(["ADE", "BRI"], read.AflByes![11]);
        Assert.Equal([0, 11], read.AflByes.Keys);
    }

    [Fact]
    public async Task A_set_draft_order_is_stored_and_outlasts_other_saves()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh() with { Status = SeasonStatus.Setup }, Token);
        Assert.Null((await store.GetAsync(stored.Season.Year, Token))!.Season.DraftOrderSet);

        var order = stored.Season.Coaches.Select(c => c.Id).Reverse().ToList();
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetDraftOrder(order), "Alex", At), Token);
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new UpdateCoach(order[0], new CoachPatch(Paid: true)), "Alex", At), Token);

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.True(read.DraftOrderSet);
    }

    [Fact]
    public async Task A_rename_is_stored_in_the_coaches_honour_roll_and_records()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = Fresh();
        season = season with
        {
            Coaches = [season.Coaches[0] with { Email = $"alex{season.Year}@example.com" }, .. season.Coaches.Skip(1)],
            HonourRoll = [new(2001, "Alex", "Billie")],
            Records = [new("3", 2001, "Alex", 250)],
        };
        var stored = await store.AddAsync(season, Token);

        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new RenameCoach("alex", "Alexander", ["Alex"]), "Alex", At), Token);

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.Equal("Alexander", read.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal(("Alexander", "Alexander"), (read.HonourRoll[0].Winner, read.Records[0].Coach));
    }

    [Fact]
    public async Task Removing_a_coach_drops_them_their_list_and_the_fixture()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var setup = TestSeason.Setup(2) with { Year = Interlocked.Increment(ref nextYear) };
        setup = setup with { Coaches = [setup.Coaches[0] with { Email = $"alex{setup.Year}@example.com" }, .. setup.Coaches.Skip(1)] };
        var stored = await store.AddAsync(setup, Token);
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new MakeFixture(3), "Alex", At), Token);

        var gone = setup.Coaches[^1].Id;
        stored = await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new RemoveCoach(gone), "Alex", At), Token);

        var read = (await store.GetAsync(stored.Season.Year, Token))!.Season;
        SameSeason.Equal(stored.Season, read);
        Assert.DoesNotContain(read.Coaches, c => c.Id == gone);
        Assert.False(read.Lists.ContainsKey(gone));
        Assert.Empty(read.Rounds);
    }

    [Fact]
    public async Task Saving_over_a_stale_read_conflicts()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await store.AddAsync(Fresh(), Token);
        await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetRoundLock(2, true), "Alex", At), Token);

        var late = SeasonCommandRunner.Run(stored.Season, new SetRoundLock(3, true), "Billie", At);

        await Assert.ThrowsAsync<ConflictException>(() => store.SaveAsync(stored, late, Token));
        Assert.Equal([1, 2], (await store.GetAsync(late.Year, Token))!.Season.LockedRounds);
    }

    [Fact]
    public async Task Saving_seasons_together_saves_none_if_one_is_stale()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var first = await store.AddAsync(Fresh(), Token);
        var second = await store.AddAsync(Fresh(), Token);
        await store.SaveAsync(second, SeasonCommandRunner.Run(second.Season, new SetRoundLock(2, true), "Alex", At), Token);

        var changes = new List<(StoredSeason, Season)>
        {
            (first, SeasonCommandRunner.Run(first.Season, new SetRoundLock(3, true), "Billie", At)),
            (second, SeasonCommandRunner.Run(second.Season, new SetRoundLock(3, true), "Billie", At)),
        };

        await Assert.ThrowsAsync<ConflictException>(() => store.SaveAllAsync(changes, Token));
        Assert.Equal([1], (await store.GetAsync(first.Season.Year, Token))!.Season.LockedRounds);
        Assert.Equal([1, 2], (await store.GetAsync(second.Season.Year, Token))!.Season.LockedRounds);

        var fresh = (await store.GetAsync(second.Season.Year, Token))!;
        var saved = await store.SaveAllAsync([(first, changes[0].Item2), (fresh, SeasonCommandRunner.Run(fresh.Season, new SetRoundLock(3, true), "Billie", At))], Token);
        Assert.Equal([[1, 3], [1, 2, 3]], saved.Select(s => s.Season.LockedRounds));
        // Another test may have saved a person since, which is the rest of the version.
        Assert.Equal(saved[0].Version.Split('|')[0], (await store.GetAsync(first.Season.Year, Token))!.Version.Split('|')[0]);
    }

    [Fact]
    public async Task A_named_team_is_stored()
    {
        CosmosDatabase.SkipWithoutEmulator();
        // A round still to be played: no scores in, so teams can be named.
        var season = Fresh();
        season = season with
        {
            Rounds = [.. season.Rounds, TestSeason.Regular(4, new Match("alex", "billie", TestSeason.Team(), TestSeason.Team()), new Match("casey", "drew", TestSeason.Team(), TestSeason.Team()))],
        };
        var stored = await store.AddAsync(season, Token);
        var round = stored.Season.Rounds[^1];
        var picks = stored.Season.Lists["alex"].Where(e => e.Delisted != true).Take(TestSeason.Slots.Count)
            .Select(e => (PoolPlayer?)new PoolPlayer(e.Player, e.Club)).ToList();
        var updated = SeasonCommandRunner.Run(stored.Season, new SubmitLineup(round.Number, "alex", picks), "Alex", At);

        await store.SaveAsync(stored, updated, Token);

        SameSeason.Equal(updated, (await store.GetAsync(updated.Year, Token))!.Season);
    }

    [Fact]
    public async Task Members_are_found_by_sign_in_email_in_any_case()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = Fresh();
        await store.AddAsync(season, Token);
        var email = season.Coaches[0].Email!;

        Assert.True(await store.IsMemberAsync(email.ToUpperInvariant(), Token));
        Assert.False(await store.IsMemberAsync("stranger@example.com", Token));
    }

    [Fact]
    public async Task A_person_keeps_their_sign_in_in_a_later_season()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var first = Fresh();
        await store.AddAsync(first, Token);
        var next = Fresh() with { Coaches = [.. first.Coaches.Select(c => c with { Email = null })] };

        await store.AddAsync(next, Token);

        Assert.Equal(first.Coaches[0].Email, (await store.GetAsync(next.Year, Token))!.Season.Coaches[0].Email);
    }

    [Fact]
    public async Task A_sign_in_is_claimed_and_reset_for_the_person_in_every_season()
    {
        CosmosDatabase.SkipWithoutEmulator();

        // People of their own: the tests share a database, and a sign-in is the person's.
        var season = Fresh();
        var earlier = await store.AddAsync(season with { Coaches = [.. season.Coaches.Select(c => c with { PersonId = $"{c.PersonId}-claims" })] }, Token);
        var later = await store.AddAsync(Fresh() with { Coaches = [.. earlier.Season.Coaches.Select(c => c with { Email = null })] }, Token);
        var email = $"casey{later.Season.Year}@example.com";
        async Task<string?> CaseyIn(int year) => (await store.GetAsync(year, Token))!.Season.Coaches.Single(c => c.Id == "casey").Email;

        var current = (await store.GetAsync(later.Season.Year, Token))!;
        await store.SaveAsync(current, new ClaimCoach("casey", email).Apply(current.Season).Season, Token);
        Assert.Equal((email, email), (await CaseyIn(earlier.Season.Year), await CaseyIn(later.Season.Year)));

        current = (await store.GetAsync(later.Season.Year, Token))!;
        await store.SaveAsync(current, new ResetSignIn("casey").Apply(current.Season).Season, Token);
        Assert.Equal((null, null), (await CaseyIn(earlier.Season.Year), await CaseyIn(later.Season.Year)));
        Assert.False(await store.IsMemberAsync(email, Token));

        // Everyone else keeps theirs, and the freed sign-in can go to another coach.
        current = (await store.GetAsync(later.Season.Year, Token))!;
        Assert.Equal(earlier.Season.Coaches[0].Email, current.Season.Coaches[0].Email);
        await store.SaveAsync(current, new ClaimCoach("drew", email).Apply(current.Season).Season, Token);
        Assert.True(await store.IsMemberAsync(email, Token));
    }
}
