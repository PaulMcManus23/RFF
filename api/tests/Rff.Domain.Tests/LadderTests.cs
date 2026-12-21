using Rff.Domain.Scoring;

namespace Rff.Domain.Tests;

public class LadderTests
{
    private readonly Season season = TestSeason.Build();

    [Fact]
    public void Orders_by_ladder_points_then_points_for()
    {
        var ladder = Ladder.Of(season);
        Assert.Equal(["alex", "casey", "billie", "drew"], ladder.Select(r => r.Coach.Id));
        Assert.Equal([8, 8, 6, 2], ladder.Select(r => r.LadderPoints));
        Assert.Equal([272, 208, 232, 168], ladder.Select(r => r.PointsFor));
    }

    [Fact]
    public void A_draw_counts_as_a_game_played_and_two_points()
    {
        var casey = Ladder.Of(season).Single(r => r.Coach.Id == "casey");
        Assert.Equal((3, 1, 0, 2), (casey.Played, casey.Won, casey.Lost, casey.Drawn));
        Assert.Equal([FormResult.D, FormResult.W, FormResult.D], casey.Form);
    }

    [Fact]
    public void Score_of_the_week_goes_to_the_top_score_and_ties_split_it()
    {
        Assert.Equal([2m, 1m, 0m, 0m], Ladder.Of(season).Select(r => r.Sow));
        var tied = TestSeason.Regular(9, TestSeason.Game("alex", 10, "billie", 10), TestSeason.Game("casey", 9, "drew", 9));
        Assert.Equal([0.5m, 0.5m], Results.ScoreOfTheWeek(tied, TeamScoring.BestOf).Select(s => s.Share));
    }

    [Fact]
    public void A_match_with_a_side_still_to_score_does_not_count()
    {
        var unplayed = season with { Rounds = [.. season.Rounds, TestSeason.Regular(4, new Match("alex", "billie", TestSeason.Scoring(10), TestSeason.Team()))] };
        Assert.Equal(3, Ladder.Of(unplayed).Single(r => r.Coach.Id == "alex").Played);
    }
}
