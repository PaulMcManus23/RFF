using System.Text.Json;
using Rff.Domain.Finals;
using Rff.Domain.Scoring;
using Rff.Domain.Serialization;

namespace Rff.Domain.Tests;

/// <summary>
/// Replays whole seasons exported from the league's workbooks and checks every figure against what
/// the workbook shows. The exports are league data, so they live outside git: these tests skip when
/// <c>season-{year}.json</c> and <c>season-{year}.expected.json</c> aren't in the data folder
/// (<c>RFF_DATA_DIR</c>, or <c>apps/web/public/data</c>).
/// </summary>
public class WorkbookReplayTests
{
    public static TheoryData<int> Years => [2020, 2021, 2022, 2023, 2024, 2025, 2026];

    [Theory]
    [MemberData(nameof(Years))]
    public void Every_team_score_matches_the_workbook(int year)
    {
        var (season, expected) = Load(year);
        foreach (var m in expected.Matches)
        {
            var match = season.Rounds.Single(r => r.Number == m.Round).Matches[m.Match];
            var result = Results.Of(match, season.Settings.TeamScoring);
            Assert.True((m.HomeTotal, m.AwayTotal) == (result.HomeTotal, result.AwayTotal), $"{year} round {m.Round} match {m.Match}");
        }
    }

    [Theory]
    [MemberData(nameof(Years))]
    public void The_ladder_matches_the_workbook_with_draws_counted(int year)
    {
        var (season, expected) = Load(year);
        var ladder = Ladder.Of(season);
        if (year != 2020)
        {
            // The 2020 sheet was put in order by hand, and gave one coach only the first of two byes.
            Assert.Equal(expected.Ladder.Select(r => r.Coach), ladder.Select(r => r.Coach.Id));
        }

        foreach (var want in expected.Ladder)
        {
            var got = ladder.Single(r => r.Coach.Id == want.Coach);
            Assert.Equal((want.Won, want.Lost, want.PointsFor), (got.Won, got.Lost, got.PointsFor));
            Assert.Equal(want.SowByResults, Math.Round(got.Sow, 6));
            // The 2026 workbook missed its one draw; the app counts it as a game and two points.
            Assert.Equal(got.Won + got.Lost + got.Drawn + got.Byes, got.Played);
            Assert.Equal((got.Won * 4) + (got.Drawn * 2) + (got.Byes * 4), got.LadderPoints);
            Assert.True(got.Drawn >= want.Drawn);
        }
    }

    [Theory]
    [MemberData(nameof(Years))]
    public void Finals_pairings_follow_the_page_playoff(int year)
    {
        var (season, _) = Load(year);
        var format = FinalsFormats.For(season.Settings.FinalsFormat);
        foreach (var stage in format.Stages)
        {
            var played = season.Rounds.Single(r => r.Stage == stage).Matches.Select(m => Pair(m.Home, m.Away!));
            var planned = format.Pairings(season, stage).Select(p => Pair(p.Home, p.Away));
            Assert.Equal(played, planned);
        }
    }

    [Theory]
    [MemberData(nameof(Years))]
    public void Money_matches_the_workbook(int year)
    {
        var (season, expected) = Load(year);
        var money = Money.Of(season);
        // The 2020 workbook set aside 11 score-of-the-week prizes for its 12 rounds, so its prize pool is one bigger.
        var extraPool = year == 2020 ? season.Settings.SowAmount : 0;
        foreach (var want in expected.Ladder)
        {
            var got = money.Rows.Single(r => r.Coach.Id == want.Coach);
            var place = money.Prizes.ToList().IndexOf(got.Prize);
            var prizeGap = place < 0 ? 0 : -extraPool * season.Settings.PrizeSplit[place];
            Assert.Equal(want.Prize + prizeGap, got.Prize);
            // Where the workbook's Ladder pays a different SOW count from its own Results sheet, the app
            // follows the results, so the balance differs by exactly that many SOW prizes.
            var sowGap = want.Disputed is null ? 0 : (want.SowByResults - want.Sow) * season.Settings.SowAmount;
            Assert.Equal((want.SowMoney + sowGap, want.Balance + sowGap + prizeGap), (got.SowMoney, got.Balance));
        }
    }

    private static (string, string) Pair(string a, string b) => string.CompareOrdinal(a, b) < 0 ? (a, b) : (b, a);

    private static (Season Season, Expected Expected) Load(int year)
    {
        var dir = DataDir();
        var seasonFile = dir is null ? null : Path.Combine(dir, $"season-{year}.json");
        var expectedFile = dir is null ? null : Path.Combine(dir, $"season-{year}.expected.json");
        Assert.SkipUnless(File.Exists(seasonFile) && File.Exists(expectedFile), $"No {year} workbook export in the data folder.");
        return (
            SeasonJson.Read(File.ReadAllText(seasonFile!)),
            JsonSerializer.Deserialize<Expected>(File.ReadAllText(expectedFile!), SeasonJson.Options)!);
    }

    private static string? DataDir()
    {
        if (Environment.GetEnvironmentVariable("RFF_DATA_DIR") is { Length: > 0 } fromEnv)
        {
            return fromEnv;
        }

        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "apps", "web", "public", "data");
            if (Directory.Exists(candidate))
            {
                return candidate;
            }
        }

        return null;
    }

    private sealed record Expected(IReadOnlyList<ExpectedMatch> Matches, IReadOnlyList<ExpectedLadderRow> Ladder);

    private sealed record ExpectedMatch(int Round, int Match, int HomeTotal, int AwayTotal);

    private sealed record ExpectedLadderRow(
        string Coach, int Won, int Lost, int Drawn, int PointsFor, decimal Sow, decimal SowByResults, decimal SowMoney, decimal Prize, decimal Balance, string? Disputed);
}
