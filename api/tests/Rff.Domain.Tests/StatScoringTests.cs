using Rff.Domain.Commands;
using Rff.Domain.Scoring;
using Rff.Domain.Serialization;

namespace Rff.Domain.Tests;

public sealed class StatScoringTests
{
    // Slots in the standard order: 0-2 forwards, 3-5 mids, 6 tackler, 7 ruck, 8-11 emergencies (EF, EM, ET, ER).
    private static Season StatsSeason() => TestSeason.Build() with
    {
        LockedRounds = [],
        Settings = CreateSeason.DefaultSettings,
    };

    private static Dictionary<Stat, int> Stats(params (Stat Stat, int Value)[] stats) => stats.ToDictionary(s => s.Stat, s => s.Value);

    private static Slot SlotAt(Season season, int round, MatchSide side, int slot)
    {
        var match = season.Rounds.First(r => r.Number == round).Matches[0];
        return (side == MatchSide.Home ? match.HomeLineup : match.AwayLineup)[slot];
    }

    [Fact]
    public void Each_position_scores_its_own_stats()
    {
        var settings = CreateSeason.DefaultSettings;
        var game = Stats((Stat.Goals, 2), (Stat.Behinds, 3), (Stat.Disposals, 20), (Stat.Tackles, 5), (Stat.Hitouts, 30), (Stat.Marks, 4));

        Assert.Equal(15, StatScoring.Points(settings, SlotCode.F, game));
        Assert.Equal(20, StatScoring.Points(settings, SlotCode.M, game));
        Assert.Equal(20, StatScoring.Points(settings, SlotCode.T, game));
        Assert.Equal(20, StatScoring.Points(settings, SlotCode.ET, game));
        Assert.Equal(38, StatScoring.Points(settings, SlotCode.R, game));
        Assert.Equal([Stat.Hitouts, Stat.Marks], StatScoring.Counted(settings, SlotCode.ER));
    }

    [Fact]
    public void A_season_that_enters_stats_works_out_the_points()
    {
        var result = new SaveScores(2, [
            new ScoreEdit(0, MatchSide.Home, 0) { Stats = Stats((Stat.Goals, 3), (Stat.Behinds, 2)) },
            new ScoreEdit(0, MatchSide.Home, 6) { Stats = Stats((Stat.Tackles, 7)) },
        ]).Apply(StatsSeason());

        Assert.Equal(20, SlotAt(result.Season, 2, MatchSide.Home, 0).Points);
        Assert.Equal(3, SlotAt(result.Season, 2, MatchSide.Home, 0).Stats![Stat.Goals]);
        Assert.Equal(28, SlotAt(result.Season, 2, MatchSide.Home, 6).Points);
    }

    [Fact]
    public void Each_season_takes_one_kind_of_score()
    {
        var points = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 40 }]);
        var stats = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Stats = Stats((Stat.Goals, 1)) }]);

        Assert.Contains("takes stats", Assert.Throws<CommandException>(() => points.Apply(StatsSeason())).Message, StringComparison.Ordinal);
        Assert.Contains("takes points", Assert.Throws<CommandException>(() => stats.Apply(TestSeason.Build() with { LockedRounds = [] })).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Stats_cannot_be_negative_and_none_clears_the_score()
    {
        var season = StatsSeason();
        Assert.Throws<CommandException>(() => new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Stats = Stats((Stat.Goals, -1)) }]).Apply(season));

        var cleared = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Stats = Stats() }]).Apply(season).Season;
        Assert.Null(SlotAt(cleared, 2, MatchSide.Home, 0).Points);
        Assert.Null(SlotAt(cleared, 2, MatchSide.Home, 0).Stats);

        var nothing = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Stats = Stats((Stat.Goals, 0)) }]).Apply(season).Season;
        Assert.Equal(0, SlotAt(nothing, 2, MatchSide.Home, 0).Points);
    }

    [Fact]
    public void Player_scoring_is_fixed_once_the_season_is_under_way()
    {
        var season = StatsSeason();
        var tackles3 = new Dictionary<Position, IReadOnlyDictionary<Stat, int>>(season.Settings.StatPoints) { [Position.T] = Stats((Stat.Tackles, 3)) };

        var error = Assert.Throws<CommandException>(() => new SaveSettings(season.Settings with { StatPoints = tackles3 }, season.Status).Apply(season));
        Assert.Contains("fixed for 2030", error.Message, StringComparison.Ordinal);
        Assert.Throws<CommandException>(() => new SaveSettings(season.Settings with { ScoreEntry = ScoreEntry.Points }, season.Status).Apply(season));

        // The same values spelt differently (a 0 written out) aren't a change, and other rules still can.
        var withZero = new Dictionary<Position, IReadOnlyDictionary<Stat, int>>(season.Settings.StatPoints) { [Position.M] = Stats((Stat.Disposals, 1), (Stat.Goals, 0)) };
        var saved = new SaveSettings(season.Settings with { StatPoints = withZero, EntryFee = 150 }, season.Status).Apply(season);
        Assert.Equal(150, saved.Season.Settings.EntryFee);
    }

    [Fact]
    public void Player_scoring_can_change_until_the_season_starts()
    {
        var season = StatsSeason() with { Status = SeasonStatus.Drafting };
        var tackles3 = new Dictionary<Position, IReadOnlyDictionary<Stat, int>>(season.Settings.StatPoints) { [Position.T] = Stats((Stat.Tackles, 3)) };

        var saved = new SaveSettings(season.Settings with { StatPoints = tackles3 }, season.Status).Apply(season).Season;

        Assert.Equal(3, saved.Settings.StatPoints[Position.T][Stat.Tackles]);
    }

    [Fact]
    public void A_stat_cannot_be_worth_less_than_nothing()
    {
        var season = StatsSeason() with { Status = SeasonStatus.Setup };
        var points = new Dictionary<Position, IReadOnlyDictionary<Stat, int>> { [Position.F] = Stats((Stat.Goals, -6)) };
        Assert.Throws<CommandException>(() => new SaveSettings(season.Settings with { StatPoints = points }, season.Status).Apply(season));
    }

    [Fact]
    public void A_new_season_enters_stats_with_last_seasons_points_per_stat()
    {
        var last = TestSeason.Build();
        var points = new Dictionary<Position, IReadOnlyDictionary<Stat, int>>(last.Settings.StatPoints) { [Position.T] = Stats((Stat.Tackles, 3)) };
        last = last with { Settings = last.Settings with { StatPoints = points } };

        var next = new CreateSeason(2031, [.. TestSeason.Coaches], [], CopyRules: true, CopyPlayers: false).Apply(last).Season;

        Assert.Equal(ScoreEntry.Stats, next.Settings.ScoreEntry);
        Assert.Equal(3, next.Settings.StatPoints[Position.T][Stat.Tackles]);
    }

    [Fact]
    public void Stats_and_points_per_stat_use_the_web_apps_spellings()
    {
        var season = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 7) { Stats = Stats((Stat.Hitouts, 10)) }]).Apply(StatsSeason()).Season;
        var json = SeasonJson.Write(season);

        Assert.Contains("\"scoreEntry\":\"stats\"", json, StringComparison.Ordinal);
        Assert.Contains("\"statPoints\":{\"F\":{\"goals\":6,\"behinds\":1}", json, StringComparison.Ordinal);
        Assert.Contains("\"stats\":{\"hitouts\":10}", json, StringComparison.Ordinal);
        var read = SeasonJson.Read(json);
        Assert.Equal(10, SlotAt(read, 2, MatchSide.Home, 7).Stats![Stat.Hitouts]);
        Assert.Equal(2, read.Settings.StatPoints[Position.R][Stat.Marks]);
    }

    [Fact]
    public void A_season_saved_before_stats_reads_as_points_with_the_standard_values()
    {
        var json = SeasonJson.Write(TestSeason.Build())
            .Replace(",\"scoreEntry\":\"points\"", "", StringComparison.Ordinal);
        var start = json.IndexOf(",\"statPoints\":", StringComparison.Ordinal);
        var end = json.IndexOf("}}", start, StringComparison.Ordinal) + 2;
        var read = SeasonJson.Read(json.Remove(start, end - start));

        Assert.Equal(ScoreEntry.Points, read.Settings.ScoreEntry);
        Assert.Equal(4, read.Settings.StatPoints[Position.T][Stat.Tackles]);
    }
}
