using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Lists;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

/// <summary>People saving at the same moment, on the real store: every change stays, or the second person is told.</summary>
public class SavingTogetherTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static readonly LeagueUser Admin = new("owner@example.com", "Owner");
    private static int nextYear = 4000;
    private readonly CosmosSeasonStore store = database.Store;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private LeagueService Service() => new(store, new FakeTimeProvider(), Options.Create(new LeagueOptions { AdminEmails = [Admin.Email] }), jottings: new CosmosJottings(database.League));

    /// <summary>A season of its own people, or of <paramref name="people"/>'s.</summary>
    private async Task<StoredSeason> AddAsync(Season season, string? people = null)
    {
        var year = Interlocked.Increment(ref nextYear);
        return await store.AddAsync(season with { Year = year, Coaches = [.. season.Coaches.Select(c => c with { PersonId = $"{c.PersonId}-{people ?? $"{year}"}" })] }, Token);
    }

    [Fact]
    public async Task Everyones_scores_stay_when_they_save_at_once()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var year = (await AddAsync(TestSeason.Build())).Season.Year;

        await Task.WhenAll(Enumerable.Range(0, 8).Select(slot =>
            Service().RunAsync(year, Admin, new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, slot) { Points = 100 + slot, Was = new() }]), Token)));

        var season = (await store.GetAsync(year, Token))!.Season;
        Assert.Equal(Enumerable.Range(100, 8), season.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup.Take(8).Select(s => s.Points!.Value));
        Assert.Equal(8, season.Audit.Count);
    }

    [Fact]
    public async Task Only_one_of_two_picks_at_once_is_taken()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await AddAsync(TestSeason.Drafting(3, 3));
        // The last pick of a round: the same coach has the next one too.
        var next = DraftRules.State(stored.Season).Next!;
        var free = ListRules.AvailablePlayers(stored.Season);

        var picks = await Task.WhenAll(Enumerable.Range(0, 4).Select(async i =>
        {
            try
            {
                await Service().RunAsync(stored.Season.Year, Admin, new MakePick(next.CoachId, free[i], next.Overall), Token);
                return true;
            }
            catch (CommandException)
            {
                return false;
            }
        }));

        Assert.Single(picks, picked => picked);
        Assert.Equal(4, DraftRules.State((await store.GetAsync(stored.Season.Year, Token))!.Season).Picks.Count);
    }

    [Fact]
    public async Task Two_people_cant_claim_the_same_coach_through_different_seasons()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var first = (await AddAsync(TestSeason.Build(), "claims")).Season.Year;
        var second = (await AddAsync(TestSeason.Build(), "claims")).Season.Year;

        async Task<bool> ClaimAsync(int year, string email)
        {
            try
            {
                await Service().ClaimCoachAsync(year, new LeagueUser(email, "New"), "casey", Token);
                return true;
            }
            catch (CommandException)
            {
                return false;
            }
        }

        var claims = await Task.WhenAll(ClaimAsync(first, "one@example.com"), ClaimAsync(second, "two@example.com"));

        Assert.Single(claims, claimed => claimed);
        var emails = (await store.HeadsAsync(Token)).Where(s => s.Year == first || s.Year == second).Select(s => s.Coaches.Single(c => c.Id == "casey").Email).ToList();
        Assert.Equal(claims[0] ? ["one@example.com", "one@example.com"] : ["two@example.com", "two@example.com"], emails);
    }

    [Fact]
    public async Task A_save_that_hasnt_seen_a_new_sign_in_conflicts()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stale = await AddAsync(TestSeason.Build(), "stale");
        var other = await AddAsync(TestSeason.Build(), "stale");
        await store.SaveAsync(other, new ClaimCoach("drew", "drew@example.com").Apply(other.Season).Season, Token);

        // Paying is about this season only, but its coaches are saved with their sign-ins.
        var paid = new UpdateCoach("alex", new CoachPatch(Paid: true));
        await Assert.ThrowsAsync<ConflictException>(() => store.SaveAsync(stale, paid.Apply(stale.Season).Season, Token));
        // Scores have nothing to do with people.
        await store.SaveAsync(stale, new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 9 }]).Apply(stale.Season).Season, Token);

        var saved = await Service().RunAsync(stale.Season.Year, Admin, paid, Token);
        Assert.Equal(("drew@example.com", true), (saved.Coaches.Single(c => c.Id == "drew").Email, saved.Coaches.Single(c => c.Id == "alex").Paid));
    }

    [Fact]
    public async Task A_sign_in_belongs_to_one_person()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await AddAsync(TestSeason.Build());
        stored = await store.SaveAsync(stored, new ClaimCoach("drew", "one-person@example.com").Apply(stored.Season).Season, Token);
        var other = await AddAsync(TestSeason.Build());

        var refused = await Assert.ThrowsAsync<CommandException>(() =>
            store.SaveAsync(other, new UpdateCoach("alex", new CoachPatch(Email: "One-Person@example.com")).Apply(other.Season).Season, Token));

        Assert.Equal("That sign-in is already linked to Drew. Reset theirs first.", refused.Message);
    }

    [Fact]
    public async Task Opening_the_app_reads_each_seasons_status_and_coaches()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var stored = await AddAsync(TestSeason.Build());

        var head = (await store.HeadsAsync(Token)).Single(s => s.Year == stored.Season.Year);

        Assert.Equal((stored.Season.Status, true), (head.Status, stored.Season.Coaches.SequenceEqual(head.Coaches)));
    }

    [Fact]
    public async Task Notes_from_several_devices_at_once_all_stay()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var jottings = new CosmosJottings(database.League);
        await Task.WhenAll(Enumerable.Range(0, 6).Select(i => jottings.SaveAsync(1, "alex", [new JottingChange($"P{i}", Wished: true, Rank: i)], Token)));
        Assert.Equal(["P0", "P1", "P2", "P3", "P4", "P5"], (await jottings.ListAsync(1, "alex", Token)).Select(j => j.Player));
    }

    [Fact]
    public async Task Rounds_of_stats_loaded_at_once_all_count()
    {
        CosmosDatabase.SkipWithoutEmulator();
        using var stats = new CosmosPlayerStats(database.League);
        Assert.Empty(await stats.SeasonGamesAsync(2031, null, Token));

        await Task.WhenAll(Enumerable.Range(1, 5).Select(round =>
            stats.SaveAsync(2031, new StoredStats(round, 9, DateTimeOffset.UnixEpoch), [new("M", round, $"Player {round}", "GEE", 1, 1, 1, 1, 1, 1)], Token)));

        Assert.Equal([1, 2, 3, 4, 5], (await stats.RoundsAsync(2031, Token)).Select(r => r.Round));
        Assert.Equal([1, 2, 3, 4, 5], (await stats.SeasonGamesAsync(2031, null, Token)).Select(g => g.Round));
    }
}
