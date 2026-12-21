using Rff.Domain.Finals;
using Rff.Domain.Scoring;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

public class FinalsTests
{
    private static readonly IFinalsFormat Top4 = FinalsFormats.For(FinalsFormat.Top4);

    // Ladder: alex, casey, billie, drew. Casey beats alex, billie beats drew, billie beats alex in
    // the prelim, then the grand final between casey (2nd, 208 for) and billie (3rd, 232 for) is drawn.
    private static Season Played(DrawnFinal rule)
    {
        var season = Build().WithFinals(
            new Round(4, Stage.Finals1, "Finals week 1", [Game("alex", 9, "casey", 10), Game("billie", 10, "drew", 9)]),
            new Round(5, Stage.Prelim, "Preliminary final", [Game("alex", 9, "billie", 10)]),
            new Round(6, Stage.Grand, "Grand final", [Game("casey", 10, "billie", 10)]));
        return season with { Settings = season.Settings with { DrawnFinal = rule } };
    }

    [Fact]
    public void Week_one_is_first_v_second_and_third_v_fourth() =>
        Assert.Equal([new Pairing("alex", "casey"), new Pairing("billie", "drew")], Top4.Pairings(Build(), Stage.Finals1));

    [Fact]
    public void The_prelim_is_the_loser_of_one_v_two_against_the_winner_of_three_v_four() =>
        Assert.Equal([new Pairing("alex", "billie")], Top4.Pairings(Played(DrawnFinal.HigherSeed), Stage.Prelim));

    [Fact]
    public void The_grand_final_is_the_winner_of_one_v_two_against_the_prelim_winner() =>
        Assert.Equal([new Pairing("casey", "billie")], Top4.Pairings(Played(DrawnFinal.HigherSeed), Stage.Grand));

    [Fact]
    public void A_later_final_waits_for_earlier_results() =>
        Assert.Throws<CommandException>(() => Top4.Pairings(Build(), Stage.Prelim));

    [Theory]
    [InlineData(DrawnFinal.HigherSeed, "casey", "billie")]
    [InlineData(DrawnFinal.PointsFor, "billie", "casey")]
    public void A_drawn_grand_final_follows_the_season_rule(DrawnFinal rule, string first, string second) =>
        Assert.Equal(new Placings(first, second, "alex"), Top4.Placings(Played(rule)));

    [Fact]
    public void Formats_not_built_yet_are_refused() =>
        Assert.Throws<CommandException>(() => FinalsFormats.For(FinalsFormat.Top6));

    [Fact]
    public void Money_pays_the_prize_split_and_score_of_the_week()
    {
        var money = Money.Of(Played(DrawnFinal.HigherSeed));
        Assert.Equal((500m, 470m), (money.Pool, money.PrizePool));
        Assert.Equal([282m, 141m, 47m], money.Prizes);
        var alex = money.Rows.Single(r => r.Coach.Id == "alex");
        Assert.Equal((20m, 47m, -58m), (alex.SowMoney, alex.Prize, alex.Balance));
    }
}
