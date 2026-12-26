using Rff.Domain.Players;

namespace Rff.Cosmos.Tests;

public sealed class CosmosPlayerStatsTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>, IDisposable
{
    private static readonly DateTimeOffset At = new(2030, 4, 1, 9, 0, 0, TimeSpan.Zero);
    private readonly CosmosPlayerStats stats = new(database.League);

    public void Dispose() => stats.Dispose();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static PlayerGame Game(int id, int goals, string match = "M1") => new(match, id, $"Player {id}", "GEE", goals, 1, 20, 4, 0, 5);

    [Fact]
    public async Task Loading_a_round_again_replaces_it_and_leaves_the_others()
    {
        CosmosDatabase.SkipWithoutEmulator();

        // No league season needed: these are the AFL's.
        await stats.SaveAsync(2030, new(0, 5, At), [Game(3, 1)], Token);
        await stats.SaveAsync(2030, new(1, 4, At), [Game(1, 2), Game(2, 0)], Token);
        await stats.SaveAsync(2029, new(1, 9, At), [Game(1, 7)], Token);
        await stats.SaveAsync(2030, new(1, 9, At.AddDays(1)), [Game(1, 3), Game(1, 5, "M2"), Game(4, 1)], Token);

        Assert.Equal([new StoredStats(0, 5, At), new StoredStats(1, 9, At.AddDays(1))], await stats.RoundsAsync(2030, Token));
        // Player 1's club played twice in the round.
        Assert.Equal([Game(1, 3), Game(1, 5, "M2"), Game(4, 1)], await stats.GamesAsync(2030, 1, Token));
        Assert.Equal([Game(3, 1)], await stats.GamesAsync(2030, 0, Token));
        Assert.Equal([Game(1, 7)], await stats.GamesAsync(2029, 1, Token));

        Assert.Equal(
            [new RoundGame(0, Game(3, 1)), new RoundGame(1, Game(1, 3)), new RoundGame(1, Game(1, 5, "M2")), new RoundGame(1, Game(4, 1))],
            (await stats.SeasonGamesAsync(2030, null, Token)).OrderBy(g => g.Round).ThenBy(g => g.Game.AflId).ThenBy(g => g.Game.MatchId));
        Assert.Equal(2, (await stats.SeasonGamesAsync(2030, 1, Token)).Count);
    }
}
