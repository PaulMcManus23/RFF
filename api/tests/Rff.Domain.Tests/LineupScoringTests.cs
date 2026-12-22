using Rff.Domain.Scoring;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

public class LineupScoringTests
{
    // Forwards 10, 20, 5 and emergency forward 30; everyone else 10.
    private static readonly IReadOnlyList<Slot> Lineup = Team(10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0);

    [Fact]
    public void Emergencies_mode_ignores_an_emergency_when_every_starter_played() =>
        Assert.Equal(35 + 30 + 10 + 10, LineupScorers.Score(Lineup, TeamScoring.Emergencies).Total);

    [Fact]
    public void Best_of_mode_counts_the_top_three_forwards_emergency_included()
    {
        var scored = LineupScorers.Score(Lineup, TeamScoring.BestOf);
        Assert.Equal(60 + 30 + 10 + 10, scored.Total);
        Assert.True(scored.Slots[8].Counts);
        Assert.Equal(2, scored.Slots[8].Replaces);
        Assert.Equal(8, scored.Slots[2].ReplacedBy);
        Assert.False(scored.Slots[2].Counts);
    }

    [Theory]
    [InlineData(TeamScoring.Emergencies)]
    [InlineData(TeamScoring.BestOf)]
    public void Both_modes_bring_an_emergency_in_for_a_starter_who_did_not_play(TeamScoring scoring)
    {
        var missing = Team(10, 20, null, 10, 10, 10, 10, 10, 4, 0, 0, 0);
        Assert.Equal(34 + 30 + 20, LineupScorers.Score(missing, scoring).Total);
    }

    [Fact]
    public void A_did_not_play_ruling_stops_a_recorded_score_counting()
    {
        var ruled = Team(10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0).Select((s, i) => i == 0 ? s with { Dnp = true } : s).ToList();
        Assert.Equal(55 + 30 + 20, LineupScorers.Score(ruled, TeamScoring.BestOf).Total);
    }

    [Fact]
    public void Best_of_gives_a_tie_to_the_starter()
    {
        var scored = LineupScorers.Score(Team(10, 20, 5, 10, 10, 10, 10, 10, 5, 0, 0, 0), TeamScoring.BestOf);
        Assert.True(scored.Slots[2].Counts);
        Assert.False(scored.Slots[8].Counts);
    }

    [Fact]
    public void An_emergency_covers_only_one_missing_starter()
    {
        var twoOut = Team(null, null, 5, 10, 10, 10, 10, 10, 7, 0, 0, 0);
        Assert.Equal(12 + 30 + 20, LineupScorers.Score(twoOut, TeamScoring.Emergencies).Total);
        Assert.Equal(12 + 30 + 20, LineupScorers.Score(twoOut, TeamScoring.BestOf).Total);
    }

    [Fact]
    public void An_emergency_for_any_position_covers_the_first_starter_who_did_not_play()
    {
        Slot Named(SlotCode pos, int? points) => new(pos, "P", "COL", points);
        Slot[] lineup = [Named(SlotCode.F, 10), Named(SlotCode.M, null), Named(SlotCode.R, null), Named(SlotCode.EA, 7), Named(SlotCode.EA, 5)];

        var scored = LineupScorers.Score(lineup, TeamScoring.Emergencies);
        Assert.Equal(22, scored.Total);
        Assert.Equal((1, 2), (scored.Slots[3].Replaces, scored.Slots[4].Replaces));

        lineup[1] = Named(SlotCode.M, 1);
        lineup[2] = Named(SlotCode.R, 1);
        Assert.Equal(12, LineupScorers.Score(lineup, TeamScoring.Emergencies).Total);
    }
}
