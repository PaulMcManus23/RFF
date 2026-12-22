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

    [Fact]
    public void Once_its_round_is_locked_a_side_that_scored_nothing_has_lost()
    {
        // Mirrored in compute.test.ts.
        var round4 = TestSeason.Regular(4, new Match("alex", "billie", TestSeason.Scoring(10), TestSeason.Team()), TestSeason.Game("casey", 9, "drew", 9));
        var open = season with { Rounds = [.. season.Rounds, round4] };
        var locked = open with { LockedRounds = [4] };

        Assert.Same(round4, Fixtures.Fixture.UnfinishedRound(open));
        Assert.Null(Fixtures.Fixture.UnfinishedRound(locked));
        var ladder = Ladder.Of(locked);
        var alex = ladder.Single(r => r.Coach.Id == "alex");
        var billie = ladder.Single(r => r.Coach.Id == "billie");
        Assert.Equal((4, 352, FormResult.W), (alex.Played, alex.PointsFor, alex.Form[^1]));
        Assert.Equal((4, 232, FormResult.L), (billie.Played, billie.PointsFor, billie.Form[^1]));
        Assert.Equal(3, Ladder.Of(open).Single(r => r.Coach.Id == "billie").Played);
    }

    [Fact]
    public void A_bye_counts_as_a_game_worth_its_own_points_and_its_score_counts()
    {
        var bye = new Match("drew", null, TestSeason.Scoring(20), []);
        var withBye = season with { Rounds = [.. season.Rounds, TestSeason.Regular(4, TestSeason.Game("alex", 10, "billie", 9), bye)] };
        var before = Ladder.Of(season).Single(r => r.Coach.Id == "drew");
        var drew = Ladder.Of(withBye).Single(r => r.Coach.Id == "drew");

        Assert.Equal((before.Played + 1, before.Won, before.Lost, 1), (drew.Played, drew.Won, drew.Lost, drew.Byes));
        Assert.Equal(before.LadderPoints + season.Settings.PointsBye, drew.LadderPoints);
        Assert.Equal((before.PointsFor + 160, before.PointsAgainst), (drew.PointsFor, drew.PointsAgainst));
        Assert.Equal(before.Sow + 1, drew.Sow);
        Assert.Equal(FormResult.B, drew.Form[^1]);
    }

    [Fact]
    public void A_bye_is_complete_once_scored_and_has_no_winner()
    {
        var scored = Results.Of(new Match("drew", null, TestSeason.Scoring(10), []), TeamScoring.Emergencies);
        Assert.Equal((true, false, null, null), (scored.Complete, scored.Draw, scored.Winner, scored.Loser));
        Assert.False(Results.Of(new Match("drew", null, TestSeason.Team(), []), TeamScoring.Emergencies).Complete);
    }
}
