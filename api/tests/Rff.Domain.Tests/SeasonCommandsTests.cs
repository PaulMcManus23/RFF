using Rff.Domain.Commands;

namespace Rff.Domain.Tests;

public class SeasonCommandsTests
{
    private readonly Season season = TestSeason.Build();

    private Season Setup => season with { Status = SeasonStatus.Setup };

    [Fact]
    public void Rejects_a_prize_split_that_is_not_100_percent()
    {
        var settings = season.Settings with { PrizeSplit = [0.5m, 0.3m, 0.1m] };
        var error = Assert.Throws<CommandException>(() => new SaveSettings(settings, SeasonStatus.InSeason).Apply(season));
        Assert.Contains("90%", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Only_changes_coaches_during_setup()
    {
        Assert.Throws<CommandException>(() => new AddCoach("Indy").Apply(season));
        var next = new AddCoach("Indy").Apply(Setup).Season;
        Assert.Equal(("indy", 5), (next.Coaches[^1].Id, next.Coaches[^1].DraftPosition));
        Assert.Empty(next.Lists["indy"]);
        Assert.Throws<CommandException>(() => new AddCoach("indy").Apply(next));
    }

    [Fact]
    public void Sets_a_full_draft_order()
    {
        var order = Setup.Coaches.Select(c => c.Id).Reverse().ToList();
        var next = new SetDraftOrder(order).Apply(Setup).Season;
        Assert.Equal(1, next.Coaches.Single(c => c.Id == order[0]).DraftPosition);
        Assert.Throws<CommandException>(() => new SetDraftOrder(order[1..]).Apply(Setup));
    }

    [Fact]
    public void Describes_coach_updates()
    {
        var result = new UpdateCoach("drew", new CoachPatch(Paid: true)).Apply(season);
        Assert.Equal("Drew marked paid", result.Detail);
        Assert.True(result.Season.Coaches.Single(c => c.Id == "drew").Paid);
    }

    [Fact]
    public void Saves_scores_only_into_open_rounds()
    {
        Assert.Throws<CommandException>(() => new SaveScores(1, []).Apply(season));
        var result = new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 99 }, new ScoreEdit(0, MatchSide.Away, 1) { Dnp = true }]).Apply(season);
        var match = result.Season.Rounds.Single(r => r.Number == 3).Matches[0];
        Assert.Equal(99, match.HomeLineup[0].Points);
        Assert.True(match.AwayLineup[1].Dnp);
        Assert.Equal(6, match.AwayLineup[1].Points);
        Assert.Equal(AuditAction.Ruling, result.Action);
        Assert.Equal("Round 3: 2 scores updated, 1 did-not-play ruling", result.Detail);
        Assert.Contains(3, new SetRoundLock(3, true).Apply(result.Season).Season.LockedRounds);
    }

    [Fact]
    public void Clears_a_score_only_when_points_are_sent_as_null()
    {
        var cleared = new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = null }]).Apply(season).Season;
        Assert.Null(cleared.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup[0].Points);
        var untouched = new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Dnp = false }]).Apply(season).Season;
        Assert.Equal(12, untouched.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup[0].Points);
    }

    [Fact]
    public void Starts_a_new_season_with_chosen_coaches_and_no_results()
    {
        var next = new CreateSeason(2031, ["alex", "billie"], ["Indy"], CopyRules: true, CopyPlayers: false).Apply(season).Season;
        Assert.Equal((2031, SeasonStatus.Setup), (next.Year, next.Status));
        Assert.Empty(next.Rounds);
        Assert.Empty(next.Players);
        Assert.Equal(["Alex", "Billie", "Indy"], next.Coaches.Select(c => c.Name));
        Assert.Throws<CommandException>(() => new CreateSeason(2031, [], ["Solo"], true, true).Apply(season));
    }

    [Fact]
    public void The_runner_logs_who_and_when_first()
    {
        var at = new DateTimeOffset(2030, 5, 1, 19, 30, 0, TimeSpan.FromHours(10));
        var next = SeasonCommandRunner.Run(season, new SetRoundLock(2, true), "Alex", at);
        Assert.Equal(new AuditEntry(at, "Alex", AuditAction.RoundLock, "Round 2 locked"), next.Audit[0]);
    }
}
