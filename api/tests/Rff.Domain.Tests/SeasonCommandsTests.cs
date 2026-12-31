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
    public void Removes_a_coach_while_the_season_is_set_up_closing_the_gap_in_the_draft_order()
    {
        var before = TestSeason.Setup();
        var order = before.Coaches.OrderBy(c => c.DraftPosition).ToList();
        Assert.Throws<CommandException>(() => new RemoveCoach(order[0].Id).Apply(season));
        Assert.Throws<CommandException>(() => new RemoveCoach("nobody").Apply(before));

        var result = new RemoveCoach(order[0].Id).Apply(before);
        Assert.DoesNotContain(result.Season.Coaches, c => c.Id == order[0].Id);
        Assert.False(result.Season.Lists.ContainsKey(order[0].Id));
        Assert.Equal(1, result.Season.Coaches.Single(c => c.Id == order[1].Id).DraftPosition);
        Assert.Equal(Enumerable.Range(1, before.Coaches.Count - 1), result.Season.Coaches.Select(c => c.DraftPosition).Order());
        Assert.Equal($"{order[0].Name} removed from 2031", result.Detail);
    }

    [Fact]
    public void Removing_a_coach_clears_a_fixture_made_with_them_in_it()
    {
        var result = new RemoveCoach("alex").Apply(Setup);
        Assert.Empty(result.Season.Rounds);
        Assert.Contains("fixture was cleared", result.Detail, StringComparison.Ordinal);
    }

    [Fact]
    public void Keeps_a_seasons_only_admin()
    {
        var before = TestSeason.Setup();
        var admin = before with { Coaches = [.. before.Coaches.Select(c => c with { IsAdmin = c.Id == "alex" })] };
        Assert.Contains("only admin", Assert.Throws<CommandException>(() => new RemoveCoach("alex").Apply(admin)).Message, StringComparison.Ordinal);
        var two = admin with { Coaches = [.. admin.Coaches.Select(c => c.Id == "billie" ? c with { IsAdmin = true } : c)] };
        Assert.Equal(before.Coaches.Count - 1, new RemoveCoach("alex").Apply(two).Season.Coaches.Count);
    }

    [Fact]
    public void Renames_a_coach_and_their_name_in_the_honour_roll_and_records()
    {
        var before = season with
        {
            HonourRoll = [new(2028, "Alex", "Billie"), new(2029, "Al", null)],
            Records = [new("3", 2028, "Al", 250), new("4", 2029, "Casey", 240)],
        };

        var result = new RenameCoach("alex", " Alexander ", ["Alex", "Al"]).Apply(before);

        Assert.Equal("Alexander", result.Season.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal(["Alexander", "Alexander"], result.Season.HonourRoll.Select(h => h.Winner));
        Assert.Equal("Billie", result.Season.HonourRoll[0].RunnerUp);
        Assert.Equal(["Alexander", "Casey"], result.Season.Records.Select(r => r.Coach));
        Assert.Equal("Alex renamed Alexander", result.Detail);
        Assert.True(RenameCoach.Touches(before, result.Season));
        Assert.Same(before.Records[1], result.Season.Records[1]);
    }

    [Fact]
    public void A_rename_leaves_a_season_without_the_coach_untouched()
    {
        var other = new RenameCoach("someone-else", "Sam", ["Samuel"]).Apply(season).Season;
        Assert.False(RenameCoach.Touches(season, other));
    }

    [Fact]
    public void A_rename_needs_a_name_free_in_the_season()
    {
        Assert.Contains("already a coach", Assert.Throws<CommandException>(() => new RenameCoach("alex", "billie", ["Alex"]).Apply(season)).Message, StringComparison.Ordinal);
        Assert.Throws<CommandException>(() => new RenameCoach("alex", " ", ["Alex"]).Apply(season));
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
    public void Knows_whether_the_draft_order_has_been_set()
    {
        Assert.Null(Setup.DraftOrderSet);

        // Even when it's drawn as it already was.
        var drawn = new SetDraftOrder([.. Setup.Coaches.Select(c => c.Id)]).Apply(Setup).Season;
        Assert.True(drawn.DraftOrderSet);

        // Taking a coach out closes the gap. Someone new goes last, which nobody chose.
        Assert.True(new RemoveCoach("drew").Apply(drawn).Season.DraftOrderSet);
        Assert.Null(new AddCoach("Indy").Apply(drawn).Season.DraftOrderSet);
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
