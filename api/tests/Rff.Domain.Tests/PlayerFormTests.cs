using Rff.Domain.Players;

namespace Rff.Domain.Tests;

public class PlayerFormTests
{
    private static RoundGame Game(int round, int goals, int id = 1, string match = "M1") => new(round, new(match, id, "Test Player", "GEE", goals, 0, 10, 0, 0, 1));

    [Fact]
    public void Adds_up_all_games_and_the_last_five_played()
    {
        // Round 6 was missed, and the order they're read in doesn't matter.
        var form = PlayerForm.Of(2029, 8, [Game(7, 6), Game(0, 100), Game(1, 1), Game(2, 2), Game(3, 3), Game(4, 4), Game(5, 5), Game(3, 9, id: 2)], [Game(1, 2), Game(2, 4), Game(1, 1, id: 3)]);

        Assert.Equal((2029, 8, 2), (form.Year, form.Rounds, form.Players.Count));
        var line = form.Players[0];
        Assert.Equal((7, 121, 70), (line.Games, line.Total[Stat.Goals], line.Total[Stat.Disposals]));
        Assert.Equal((5, 20), (line.RecentGames, line.Recent[Stat.Goals]));
        Assert.DoesNotContain(Stat.Tackles, line.Total.Keys);
        Assert.Equal(1, form.Players[1].RecentGames);
        Assert.Equal((2, 6), (line.Before!.Games, line.Before.Total[Stat.Goals]));
        Assert.Null(form.Players[1].Before);
    }

    [Fact]
    public void Shows_rounds_a_player_missed()
    {
        var season = PlayerSeason.Of(2029, [2, 0, 1], [Game(0, 3), Game(2, 5, match: "M2"), Game(2, 0)]);
        // They played twice in round 2.
        Assert.Equal([0, 1, 2, 2], season.Rounds.Select(r => r.Round));
        Assert.Equal([3, null, 0, 5], season.Rounds.Select(r => r.Stats?[Stat.Goals]));
    }
}
