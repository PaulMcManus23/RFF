using Rff.Domain.Commands;
using Rff.Domain.Fixtures;

namespace Rff.Domain.Tests;

public class AflByesTests
{
    private static Season With(params (int Round, string[] Clubs)[] byes) => Set(byes).Season;

    private static CommandResult Set(params (int Round, string[] Clubs)[] byes) =>
        new SetAflByes(byes.ToDictionary(b => b.Round, IReadOnlyList<string> (b) => b.Clubs)).Apply(TestSeason.Build());

    [Fact]
    public void A_club_has_a_bye_in_the_AFL_round_a_week_is_played_in()
    {
        var season = With((2, ["GEE", "ADE"]), (5, ["COL"]));
        var round = season.Rounds[1];
        Assert.Equal(["ADE", "GEE"], AflByes.Of(season, round));
        Assert.True(AflByes.HasBye(season, round, "GEE"));
        Assert.False(AflByes.HasBye(season, round, "COL"));
        Assert.False(AflByes.HasBye(season, round, null));

        var moved = new SetLockouts([new Lockout(2, 5)]).Apply(season).Season;
        Assert.Equal(["COL"], AflByes.Of(moved, moved.Rounds[1]));
    }

    [Fact]
    public void Nobody_has_a_bye_until_they_are_known()
    {
        var season = TestSeason.Build();
        Assert.Empty(AflByes.Of(season, season.Rounds[1]));
    }

    [Fact]
    public void Setting_them_replaces_what_was_there_and_says_which_rounds()
    {
        var first = Set((12, ["GEE"]), (11, ["ADE"]), (13, []));
        Assert.Equal((AuditAction.Fixture, "AFL byes set for AFL rounds 11, 12"), (first.Action, first.Detail));
        var second = new SetAflByes(new Dictionary<int, IReadOnlyList<string>> { [0] = ["COL"] }).Apply(first.Season);
        Assert.Equal([0], second.Season.AflByes!.Keys);
        Assert.Equal("AFL byes set for AFL round 0", second.Detail);
    }

    [Fact]
    public void Refuses_clubs_and_rounds_there_are_not_and_nothing_at_all()
    {
        Assert.Equal("There's no AFL club XYZ.", Assert.Throws<CommandException>(() => Set((11, ["XYZ"]))).Message);
        Assert.Contains("between 0 and 30", Assert.Throws<CommandException>(() => Set((31, ["ADE"]))).Message, StringComparison.Ordinal);
        Assert.Equal("No byes to set.", Assert.Throws<CommandException>(() => Set((11, []))).Message);
    }
}
