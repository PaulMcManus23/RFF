using Microsoft.EntityFrameworkCore;
using Rff.Domain.Commands;
using Rff.Domain.Lineups;
using Rff.Domain.Tests;

namespace Rff.Data.Tests;

public class SqlSeasonStoreTests(SqlDatabase database) : IClassFixture<SqlDatabase>
{
    private static readonly DateTimeOffset At = new(2030, 4, 1, 19, 30, 0, TimeSpan.FromHours(10));
    private static int nextYear = 3000;
    private readonly SqlSeasonStore store = database.Store;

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
        SqlDatabase.SkipWithoutServer();
        var season = Fresh();

        var added = await store.AddAsync(season, Token);
        var read = await store.GetAsync(season.Year, Token);

        Assert.NotNull(read);
        SameSeason.Equal(season, read.Season);
        Assert.Equal(added.Version, read.Version);
        Assert.Contains(season.Year, await store.YearsAsync(Token));
    }

    [Fact]
    public async Task A_missing_year_reads_as_null()
    {
        SqlDatabase.SkipWithoutServer();
        Assert.Null(await store.GetAsync(1800, Token));
    }

    [Fact]
    public async Task Adding_a_year_twice_conflicts()
    {
        SqlDatabase.SkipWithoutServer();
        var season = Fresh();
        await store.AddAsync(season, Token);

        await Assert.ThrowsAsync<ConflictException>(() => store.AddAsync(season, Token));
    }

    [Fact]
    public async Task Saving_scores_rewrites_only_that_round_and_adds_one_audit_row()
    {
        SqlDatabase.SkipWithoutServer();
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
    public async Task Every_part_of_a_season_can_change_in_one_save()
    {
        SqlDatabase.SkipWithoutServer();
        var stored = await store.AddAsync(Fresh(), Token);
        var season = stored.Season;
        var updated = season with
        {
            Status = SeasonStatus.Finals,
            LockedRounds = [1, 2],
            Settings = season.Settings with { TeamScoring = TeamScoring.BestOf, SowAmount = 7.5m },
            Coaches = [.. season.Coaches.Select(c => c with { Owed = 12.5m, Paid = true })],
            Players = [.. season.Players.Skip(1), new PoolPlayer("New Player", null)],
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
    public async Task Saving_over_a_stale_read_conflicts()
    {
        SqlDatabase.SkipWithoutServer();
        var stored = await store.AddAsync(Fresh(), Token);
        await store.SaveAsync(stored, SeasonCommandRunner.Run(stored.Season, new SetRoundLock(2, true), "Alex", At), Token);

        var late = SeasonCommandRunner.Run(stored.Season, new SetRoundLock(3, true), "Billie", At);

        await Assert.ThrowsAsync<ConflictException>(() => store.SaveAsync(stored, late, Token));
        Assert.Equal([1, 2], (await store.GetAsync(late.Year, Token))!.Season.LockedRounds);
    }

    [Fact]
    public async Task A_named_team_is_stored_with_its_coach()
    {
        SqlDatabase.SkipWithoutServer();
        var stored = await store.AddAsync(Fresh(), Token);
        var round = stored.Season.Rounds[^1];
        var picks = stored.Season.Lists["alex"].Where(e => e.Delisted != true).Take(TestSeason.Slots.Count)
            .Select(e => (PoolPlayer?)new PoolPlayer(e.Player, e.Club)).ToList();
        var updated = SeasonCommandRunner.Run(stored.Season, new SubmitLineup(round.Number, "alex", picks, Override: true), "Alex", At);

        await store.SaveAsync(stored, updated, Token);

        await using var db = await database.Contexts.CreateDbContextAsync(Token);
        var alexSlots = await db.LineupSlots.CountAsync(s => s.Year == updated.Year && s.Round == round.Number && s.CoachId == "alex", Token);
        Assert.Equal(TestSeason.Slots.Count, alexSlots);
    }

    [Fact]
    public async Task Members_are_found_by_sign_in_email_in_any_case()
    {
        SqlDatabase.SkipWithoutServer();
        var season = Fresh();
        await store.AddAsync(season, Token);
        var email = season.Coaches[0].Email!;

        Assert.True(await store.IsMemberAsync(email.ToUpperInvariant(), Token));
        Assert.False(await store.IsMemberAsync("stranger@example.com", Token));
    }

    [Fact]
    public async Task A_person_keeps_their_sign_in_in_a_later_season()
    {
        SqlDatabase.SkipWithoutServer();
        var first = Fresh();
        await store.AddAsync(first, Token);
        var next = Fresh() with { Coaches = [.. first.Coaches.Select(c => c with { Email = null })] };

        await store.AddAsync(next, Token);

        Assert.Equal(first.Coaches[0].Email, (await store.GetAsync(next.Year, Token))!.Season.Coaches[0].Email);
    }
}
