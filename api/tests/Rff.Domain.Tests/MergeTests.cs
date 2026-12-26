using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Lineups;
using Rff.Domain.Scoring;

namespace Rff.Domain.Tests;

/// <summary>Two people working from the same page: neither undoes the other's change without being told.</summary>
public sealed class MergeTests
{
    private static readonly DateTimeOffset Now = new(2030, 4, 2, 9, 0, 0, TimeSpan.Zero);

    private static readonly Season Points = TestSeason.Build();

    private static readonly Season StatsSeason = TestSeason.Build() with { LockedRounds = [], Settings = CreateSeason.DefaultSettings };

    private static Slot SlotAt(Season season, int slot) => season.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup[slot];

    /// <summary>An edit to round 3's first home team, made by someone looking at <paramref name="seen"/>.</summary>
    private static ScoreEdit Edit(Season seen, int slot)
    {
        var was = SlotAt(seen, slot);
        return new ScoreEdit(0, MatchSide.Home, slot) { Player = was.Player, Club = was.Club, Was = new ScoreSeen(was.Points, was.Stats) };
    }

    private static Dictionary<Stat, int> Stats(params (Stat Stat, int Value)[] stats) => stats.ToDictionary(s => s.Stat, s => s.Value);

    [Fact]
    public void Scores_for_different_players_both_stay()
    {
        var first = new SaveScores(3, [Edit(Points, 0) with { Points = 40 }]).Apply(Points).Season;
        var both = new SaveScores(3, [Edit(Points, 1) with { Points = 50 }]).Apply(first).Season;
        Assert.Equal((40, 50), (SlotAt(both, 0).Points, SlotAt(both, 1).Points));
    }

    [Fact]
    public void A_score_someone_else_changed_is_shown_not_overwritten()
    {
        var first = new SaveScores(3, [Edit(Points, 0) with { Points = 40 }]).Apply(Points).Season;
        var late = Edit(Points, 0) with { Points = 45 };

        var clash = Assert.Throws<ChangedException>(() => new SaveScores(3, [late]).Apply(first));

        Assert.Equal("Someone else changed this while you had it open: P0 (now 40). Save again to use yours.", clash.Message);
        // Saving again has seen the 40.
        Assert.Equal(45, SlotAt(new SaveScores(3, [Edit(first, 0) with { Points = 45 }]).Apply(first).Season, 0).Points);
    }

    [Fact]
    public void Two_people_entering_the_same_score_is_no_clash()
    {
        var save = new SaveScores(3, [Edit(Points, 0) with { Points = 40 }]);
        Assert.Equal(40, SlotAt(save.Apply(save.Apply(Points).Season).Season, 0).Points);
    }

    [Fact]
    public void Stats_merge_one_stat_at_a_time()
    {
        var goals = new SaveScores(3, [Edit(StatsSeason, 0) with { Stats = Stats((Stat.Goals, 3)) }]).Apply(StatsSeason).Season;
        var both = new SaveScores(3, [Edit(StatsSeason, 0) with { Stats = Stats((Stat.Behinds, 2)) }]).Apply(goals).Season;

        Assert.Equal(Stats((Stat.Goals, 3), (Stat.Behinds, 2)), SlotAt(both, 0).Stats!);
        Assert.Equal(20, SlotAt(both, 0).Points);
        Assert.Throws<ChangedException>(() => new SaveScores(3, [Edit(StatsSeason, 0) with { Stats = Stats((Stat.Goals, 4)) }]).Apply(both));
    }

    [Fact]
    public void A_score_follows_its_player_when_the_team_changes()
    {
        var edit = Edit(Points, 0) with { Points = 40 };
        Season With(Func<Slot, int, Slot> change) => Points with
        {
            Rounds = [.. Points.Rounds.Select(r => r.Number != 3 ? r : r with
            {
                Matches = [.. r.Matches.Select((m, i) => i != 0 ? m : m with { HomeLineup = [.. m.HomeLineup.Select(change)] })],
            })],
        };

        var swapped = With((s, i) => i switch { 0 => s with { Player = "P1" }, 1 => s with { Player = "P0" }, _ => s });
        var saved = new SaveScores(3, [edit]).Apply(swapped).Season;
        Assert.Equal(("P0", 40), (SlotAt(saved, 1).Player, SlotAt(saved, 1).Points));
        Assert.Equal(SlotAt(swapped, 0), SlotAt(saved, 0));

        var gone = With((s, i) => i == 0 ? s with { Player = "Someone new" } : s);
        Assert.Contains("P0 isn't in that team any more", Assert.Throws<ChangedException>(() => new SaveScores(3, [edit]).Apply(gone)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Different_settings_both_stay()
    {
        var seen = new SettingsSeen(Points.Settings, Points.Status);
        var fee = new SaveSettings(Points.Settings with { EntryFee = 75 }, Points.Status, seen).Apply(Points).Season;
        var both = new SaveSettings(Points.Settings with { PrizeSplit = [0.5m, 0.3m, 0.2m] }, Points.Status, seen).Apply(fee).Season;

        Assert.Equal(75, both.Settings.EntryFee);
        Assert.Equal([0.5m, 0.3m, 0.2m], both.Settings.PrizeSplit);
    }

    [Fact]
    public void A_setting_someone_else_changed_is_named_not_overwritten()
    {
        var seen = new SettingsSeen(Points.Settings, Points.Status);
        var first = new SaveSettings(Points.Settings with { EntryFee = 75 }, Points.Status, seen).Apply(Points).Season;
        var late = Points.Settings with { EntryFee = 80 };

        var clash = Assert.Throws<ChangedException>(() => new SaveSettings(late, Points.Status, seen).Apply(first));

        Assert.Equal("Someone else changed this while you had it open: entry fee. Save again to use yours.", clash.Message);
        var again = new SaveSettings(late, Points.Status, new SettingsSeen(first.Settings, first.Status)).Apply(first).Season;
        Assert.Equal(80, again.Settings.EntryFee);
    }

    [Fact]
    public void An_untouched_status_doesnt_undo_someone_elses()
    {
        var finals = Points with { Status = SeasonStatus.Finals };
        var saved = new SaveSettings(Points.Settings with { EntryFee = 75 }, Points.Status, new SettingsSeen(Points.Settings, Points.Status)).Apply(finals).Season;
        Assert.Equal(SeasonStatus.Finals, saved.Status);
    }

    [Fact]
    public void Undo_takes_back_only_the_pick_it_names()
    {
        var six = TestSeason.Drafting(6, 3);
        var last = DraftRules.State(six).Picks[^1];
        var undo = new UndoPick(last.Overall, last.Player);
        var five = undo.Apply(six).Season;

        Assert.Equal(5, DraftRules.State(five).Picks.Count);
        Assert.Contains("Pick 6 isn't the last pick any more", Assert.Throws<ChangedException>(() => undo.Apply(five)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_draft_order_changed_since_it_was_seen_isnt_overwritten()
    {
        var setup = TestSeason.Setup();
        var first = new SetDraftOrder(["billie", "alex", "casey", "drew"], TestSeason.Coaches).Apply(setup).Season;
        var late = new SetDraftOrder(["alex", "casey", "billie", "drew"], TestSeason.Coaches);
        Assert.Throws<ChangedException>(() => late.Apply(first));
        Assert.Equal("casey", (late with { Was = ["billie", "alex", "casey", "drew"] }).Apply(first).Season.Coaches.Single(c => c.DraftPosition == 2).Id);
    }

    [Fact]
    public void A_team_changed_since_it_was_seen_isnt_overwritten()
    {
        var season = Points with
        {
            Rounds = [.. Points.Rounds, TestSeason.Regular(4, new Match("alex", "billie", Blank(), Blank()), new Match("casey", "drew", Blank(), Blank()))],
        };
        List<PoolPlayer?> list = [.. LineupRules.EligiblePlayers(season, "alex", 4).Take(13).Select(p => new PoolPlayer(p.Player, p.Club))];
        var (one, two) = (list[..12], list[1..]);

        // Both opened the page before a team was named.
        var first = new SubmitLineup(4, "alex", one, Was: []).Apply(season, Now).Season;
        var clash = Assert.Throws<ChangedException>(() => new SubmitLineup(4, "alex", two, Was: []).Apply(first, Now));

        Assert.Contains("Alex's team for round 4 was changed", clash.Message, StringComparison.Ordinal);
        Assert.Equal(first.Rounds, new SubmitLineup(4, "alex", one, Was: []).Apply(first, Now).Season.Rounds, (a, b) => a.Matches[0].HomeLineup.SequenceEqual(b.Matches[0].HomeLineup));
        var again = new SubmitLineup(4, "alex", two, Was: one).Apply(first, Now).Season;
        Assert.Equal(two.Select(p => p!.Player), again.Rounds[^1].Matches[0].HomeLineup.Select(s => s.Player));
    }

    private static IReadOnlyList<Slot> Blank() => [.. TestSeason.Slots.Select(p => new Slot(p, "", null, null))];
}
