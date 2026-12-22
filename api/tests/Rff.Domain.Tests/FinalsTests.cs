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

    private static readonly IFinalsFormat Top5 = FinalsFormats.For(FinalsFormat.Top5);

    // Ladder: alex, casey, billie, drew, then erin (no games). Week 1: billie beats casey, erin
    // beats drew. Week 2: alex beats billie, casey beats erin. Prelim: casey beats billie. Grand
    // final: alex beats casey.
    private static Season FiveCoaches() => Build() with
    {
        Coaches = [.. Build().Coaches, new Coach("erin", "erin", "Erin", 5, 0, false)],
    };

    private static Season FivePlayed() => FiveCoaches().WithFinals(
        new Round(4, Stage.Finals1, "Finals week 1", [Game("casey", 9, "billie", 10), Game("drew", 9, "erin", 10)]),
        new Round(5, Stage.Finals2, "Finals week 2", [Game("alex", 10, "billie", 9), Game("casey", 10, "erin", 9)]),
        new Round(6, Stage.Prelim, "Preliminary final", [Game("billie", 9, "casey", 10)]),
        new Round(7, Stage.Grand, "Grand final", [Game("alex", 10, "casey", 9)]));

    [Fact]
    public void Top_five_week_one_is_second_v_third_and_fourth_v_fifth() =>
        Assert.Equal([new Pairing("casey", "billie"), new Pairing("drew", "erin")], Top5.Pairings(FiveCoaches(), Stage.Finals1));

    [Fact]
    public void Top_five_week_two_brings_in_first_against_the_winner_of_two_v_three() =>
        Assert.Equal([new Pairing("alex", "billie"), new Pairing("casey", "erin")], Top5.Pairings(FivePlayed(), Stage.Finals2));

    [Fact]
    public void Top_five_prelim_is_the_loser_of_firsts_game_against_the_other_winner() =>
        Assert.Equal([new Pairing("billie", "casey")], Top5.Pairings(FivePlayed(), Stage.Prelim));

    [Fact]
    public void Top_five_grand_final_is_the_winner_of_firsts_game_against_the_prelim_winner()
    {
        Assert.Equal([new Pairing("alex", "casey")], Top5.Pairings(FivePlayed(), Stage.Grand));
        Assert.Equal(new Placings("alex", "casey", "billie"), Top5.Placings(FivePlayed()));
    }

    [Fact]
    public void Top_five_needs_five_coaches() =>
        Assert.Throws<CommandException>(() => Top5.Pairings(Build(), Stage.Finals1));

    [Fact]
    public void Money_pays_the_prize_split_and_score_of_the_week()
    {
        var money = Money.Of(Played(DrawnFinal.HigherSeed));
        Assert.Equal((500m, 470m), (money.Pool, money.PrizePool));
        Assert.Equal([282m, 141m, 47m], money.Prizes);
        var alex = money.Rows.Single(r => r.Coach.Id == "alex");
        Assert.Equal((20m, 47m, -58m), (alex.SowMoney, alex.Prize, alex.Balance));
    }

    [Fact]
    public void Prizes_round_halves_up_to_whole_dollars()
    {
        // 4 × $30 less 3 SOWs of $10 is $90; 35% of it is $31.50. The web's FinalsTests twin checks the same.
        var season = Played(DrawnFinal.HigherSeed);
        season = season with { Settings = season.Settings with { EntryFee = 30m, PrizeSplit = [0.35m, 0.35m, 0.3m] } };

        Assert.Equal([32m, 32m, 27m], Money.Of(season).Prizes);
    }

    [Fact]
    public void Money_in_a_format_not_built_yet_pays_no_prizes()
    {
        var season = Played(DrawnFinal.HigherSeed);
        season = season with { Settings = season.Settings with { FinalsFormat = FinalsFormat.Top6 } };

        var money = Money.Of(season);

        Assert.All(money.Rows, r => Assert.Equal(0m, r.Prize));
        Assert.Equal(20m, money.Rows.Single(r => r.Coach.Id == "alex").SowMoney);
    }
}
