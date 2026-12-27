using Rff.Domain.Commands;
using Rff.Domain.Lists;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

/// <summary>
/// The Cosmos DB store rewrites only the parts of a season a command replaced (reference equality), so
/// the everyday commands must hand back untouched parts as the very same objects.
/// </summary>
public class UntouchedPartsTests
{
    [Fact]
    public void Saving_a_score_replaces_only_that_round()
    {
        var season = Build();

        var saved = new SaveScores(2, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 15 }]).Apply(season).Season;

        Assert.NotSame(season.Rounds[1], saved.Rounds[1]);
        Assert.Same(season.Rounds[0], saved.Rounds[0]);
        Assert.Same(season.Rounds[2], saved.Rounds[2]);
        Assert.Same(season.Coaches, saved.Coaches);
        Assert.Same(season.Lists, saved.Lists);
        Assert.Same(season.Players, saved.Players);
        Assert.Same(season.HonourRoll, saved.HonourRoll);
        Assert.Same(season.Records, saved.Records);
    }

    [Fact]
    public void A_list_change_replaces_only_the_lists()
    {
        var season = Build();

        var changed = new ChangeList("alex", "5", Player(90), 3).Apply(season).Season;

        Assert.NotSame(season.Lists, changed.Lists);
        Assert.Same(season.Lists["billie"], changed.Lists["billie"]);
        Assert.Same(season.Rounds, changed.Rounds);
        Assert.Same(season.Coaches, changed.Coaches);
        Assert.Same(season.Players, changed.Players);
    }

    [Fact]
    public void Locking_a_round_touches_no_part_of_the_season()
    {
        var season = Build();

        var locked = new SetRoundLock(2, true).Apply(season).Season;

        Assert.Equal([1, 2], locked.LockedRounds);
        Assert.Same(season.Rounds, locked.Rounds);
        Assert.Same(season.Lists, locked.Lists);
        Assert.Same(season.Coaches, locked.Coaches);
    }
}
