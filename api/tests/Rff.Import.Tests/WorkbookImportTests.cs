using ClosedXML.Excel;
using Rff.Domain.Commands;
using Rff.Domain.Scoring;

namespace Rff.Import.Tests;

public sealed class WorkbookImportTests : IDisposable
{
    private readonly string path = TestWorkbook.Save();
    private readonly WorkbookSeason result;

    public WorkbookImportTests() =>
        result = WorkbookImport.Read(path, 2030, new Dictionary<string, string> { ["Hal"] = "harold" });

    private Season Season => result.Season;

    public void Dispose() => File.Delete(path);

    [Fact]
    public void Reads_a_complete_season_of_21_rounds_and_three_finals_weeks()
    {
        Assert.Equal(SeasonStatus.Complete, Season.Status);
        Assert.Equal(24, Season.Rounds.Count);
        Assert.Equal(Enumerable.Range(1, 24), Season.LockedRounds);
        Assert.Equal([Stage.Finals1, Stage.Prelim, Stage.Grand], Season.Rounds.Skip(21).Select(r => r.Stage));
        Assert.Equal("Test Bowl XXX", Season.Rounds[^1].Name);
        Assert.Equal(4, Season.Rounds[0].Matches.Count);
        Assert.Equal(2, Season.Rounds[21].Matches.Count);
    }

    [Fact]
    public void Reads_the_2024_layout_of_18_rounds_ten_coaches_and_a_top_five()
    {
        var path2024 = TestWorkbook.Save2024();
        try
        {
            var season = WorkbookImport.Read(path2024, 2024).Season;
            Assert.Equal(22, season.Rounds.Count);
            Assert.Equal([Stage.Finals1, Stage.Finals2, Stage.Prelim, Stage.Grand], season.Rounds.Skip(18).Select(r => r.Stage));
            Assert.Equal(5, season.Rounds[0].Matches.Count);
            Assert.Equal(10, season.Coaches.Count);
            Assert.Equal((FinalsFormat.Top5, 100m), (season.Settings.FinalsFormat, season.Settings.EntryFee));
        }
        finally
        {
            File.Delete(path2024);
        }
    }

    [Fact]
    public void Reads_the_quirks_of_the_older_workbooks()
    {
        var older = TestWorkbook.Save2024();
        try
        {
            using (var workbook = new XLWorkbook(older))
            {
                var players = workbook.Worksheet("Players");
                players.Clear();
                players.Cell(1, 3).Value = "Team";
                players.Cell(2, 1).Value = "Sam Solo (vc)";
                players.Cell(2, 2).Value = "1 Sam Solo";
                players.Cell(2, 3).Value = "Dees";

                var round = workbook.Worksheet("R1");
                round.Cell("A3").Value = "";
                round.Cell("B3").Value = "Rookie One (Tigers) r";
                round.Cell("B4").Value = "Captain Two (c) (Syd";
                round.Cell("B5").Value = "sam solo";

                workbook.Worksheet("Lists").Cell(29, 1).Value = "Sup";
                workbook.Worksheet("Lists").Cell(29, 2).Value = "Geelong";

                // Alex, top of the ladder, is in the sheet's second game.
                var week2 = workbook.Worksheet("Final wk2");
                (week2.Cell("B2").Value, week2.Cell("I2").Value) = ("Casey", "Alex");
                workbook.Save();
            }

            var season = WorkbookImport.Read(older, 2023).Season;
            var slots = season.Rounds[0].Matches[0].HomeLineup;
            Assert.Equal((SlotCode.F, "Rookie One", "RIC"), (slots[0].Pos, slots[0].Player, slots[0].Club));
            Assert.Equal(("Captain Two", "SYD"), (slots[1].Player, slots[1].Club));
            Assert.Equal("MEL", slots[2].Club);
            Assert.Equal([new PoolPlayer("Sam Solo", "MEL")], season.Players);
            Assert.DoesNotContain(season.Lists["alex"], e => e.Player == "Geelong");
            Assert.Equal("alex", season.Rounds.Single(r => r.Stage == Stage.Finals2).Matches[0].Home);
        }
        finally
        {
            File.Delete(older);
        }
    }

    [Fact]
    public void Reads_the_2020_layout_of_byes_and_emergencies_for_any_position()
    {
        var path2020 = TestWorkbook.Save2020();
        try
        {
            var result2020 = WorkbookImport.Read(path2020, 2020);
            var season = result2020.Season;
            Assert.Equal([Stage.Regular, Stage.Regular, Stage.Finals1, Stage.Finals2, Stage.Prelim, Stage.Grand], season.Rounds.Select(r => r.Stage));
            Assert.Equal("Enchilada Bowl XX", season.Rounds[^1].Name);
            Assert.Equal(11, season.Coaches.Count);
            Assert.Equal([5, 5], season.Rounds.Take(2).Select(r => r.Matches.Count(m => !m.IsBye)));
            Assert.Equal(["kit", "alex"], season.Rounds.Take(2).Select(r => r.Matches.Single(m => m.IsBye).Home));

            var bye = Results.Of(season.Rounds[0].Matches[^1], season.Settings.TeamScoring);
            Assert.Equal((TeamScoring.Emergencies, 75, true), (season.Settings.TeamScoring, bye.HomeTotal, bye.Complete));
            Assert.Equal([SlotCode.EA, SlotCode.EA], season.Settings.Slots.Skip(8));

            Assert.Equal([0m, 100m, 0m], season.Coaches.Take(3).Select(c => c.Owed));
            Assert.Equal(-99, result2020.Expected.Ladder[1].Balance);
            Assert.Equal([1m, 0m], result2020.Expected.Ladder.Take(2).Select(r => r.SowByResults));
            Assert.Equal(("Alex Pick 1", true), (season.Lists["alex"][0].Player, season.Lists["alex"][0].Delisted));
            Assert.Null(season.Lists["billie"][0].Delisted);
        }
        finally
        {
            File.Delete(path2020);
        }
    }

    [Fact]
    public void Without_an_entry_fee_column_the_default_and_a_top_four_apply() =>
        Assert.Equal((FinalsFormat.Top4, CreateSeason.DefaultSettings.EntryFee), (Season.Settings.FinalsFormat, Season.Settings.EntryFee));

    [Fact]
    public void Works_out_the_scoring_rule_from_the_workbooks_own_totals()
    {
        Assert.Equal(TeamScoring.BestOf, Season.Settings.TeamScoring);
        Assert.Contains(result.Notes, n => n.Contains("Round 1 match 0 home: workbook 120, best-of 120, emergencies 80", StringComparison.Ordinal));
        Assert.Equal(120, Results.Of(Season.Rounds[0].Matches[0], Season.Settings.TeamScoring).HomeTotal);
    }

    [Fact]
    public void Reads_players_clubs_and_rulings()
    {
        var slot = Season.Rounds[0].Matches[0].HomeLineup[0];
        Assert.Equal(new Slot(SlotCode.F, "Alex Player 0", "GEE", 10), slot);

        var ruck = Season.Rounds[1].Matches[0].AwayLineup[7];
        Assert.Equal((SlotCode.R, (int?)null, (bool?)true, "DNP - sore"), (ruck.Pos, ruck.Points, ruck.Dnp, ruck.Note));
    }

    [Fact]
    public void Reads_lists_with_changes_and_delistings_and_skips_other_columns()
    {
        Assert.Equal(["alex", "billie", "casey", "drew", "erin", "frankie", "gus", "harold"], Season.Lists.Keys);
        var alex = Season.Lists["alex"];
        Assert.Equal(new ListEntry("1", "Alex Pick 1", "SYD", false), alex[0]);
        Assert.True(alex[1].Delisted);
        Assert.Equal(new ListEntry("D1", "Alex Change", "WBD", true), alex[2]);
        Assert.Null(Season.Lists["billie"][1].Delisted);
    }

    [Fact]
    public void Maps_renamed_people_and_orders_coaches_by_draft_position()
    {
        Assert.Equal("harold", Season.Coaches[0].Id);
        Assert.Equal("Hal", Season.Coaches[0].Name);
        Assert.Equal(Enumerable.Range(1, 8), Season.Coaches.Select(c => c.DraftPosition));
        var alex = Season.Coaches.Single(c => c.Id == "alex");
        Assert.Equal((25.5m, false), (alex.Owed, alex.Paid));
    }

    [Fact]
    public void Flags_where_the_ladder_and_results_sheets_disagree()
    {
        var alex = result.Expected.Ladder.Single(r => r.Coach == "alex");
        Assert.Equal((2m, 1m), (alex.Sow, alex.SowByResults));
        Assert.Equal("Ladder pays 2.0 SOW, Results sheet awards 1", alex.Disputed);

        var billie = result.Expected.Ladder.Single(r => r.Coach == "billie");
        Assert.Equal(0.5m, billie.SowByResults);
    }

    [Fact]
    public void Keeps_the_workbooks_figures_to_check_against()
    {
        Assert.Equal(4 * 21 + 2 + 1 + 1, result.Expected.Matches.Count);
        Assert.Equal(new MatchFigures(1, 0, 120, 80), result.Expected.Matches[0]);
        Assert.Equal((21, 21, 0, 1700, 84), result.Expected.Ladder[0] is var a ? (a.Played, a.Won, a.Lost, a.PointsFor, a.LadderPoints) : default);
    }

    [Fact]
    public void Reads_the_pool_honour_roll_and_records()
    {
        Assert.Equal([new PoolPlayer("Pool One", "BRI"), new PoolPlayer("Pool Two", "GWS")], Season.Players);
        Assert.Equal([new HonourRollEntry(2029, "Alex", "Billie"), new HonourRollEntry(2028, "Casey", null)], Season.HonourRoll);
        Assert.Equal([new RecordScore("5", 2029, "Alex", 200)], Season.Records);
    }
}
