using Rff.Domain.Draft;
using Rff.Domain.Fixtures;
using Rff.Domain.Lists;

namespace Rff.Domain.Tests;

// The same cases as the web app's draft.test.ts.
public class DraftRulesTests
{
    [Fact]
    public void The_order_snakes()
    {
        var season = TestSeason.Setup(3);
        Assert.Equal(new DraftSlot(1, 1, "alex"), DraftRules.Slot(season, 1));
        Assert.Equal(new DraftSlot(4, 1, "drew"), DraftRules.Slot(season, 4));
        Assert.Equal(new DraftSlot(5, 2, "drew"), DraftRules.Slot(season, 5));
        Assert.Equal(new DraftSlot(8, 2, "alex"), DraftRules.Slot(season, 8));
        Assert.Equal("alex", DraftRules.Slot(season, 9).CoachId);
        Assert.Equal(8, DraftRules.Overall(season, "alex", 2));
    }

    [Fact]
    public void Opening_puts_the_first_pick_on_the_clock()
    {
        var result = new OpenDraft().Apply(TestSeason.Setup());

        Assert.Equal(SeasonStatus.Drafting, result.Season.Status);
        Assert.Equal(AuditAction.Draft, result.Action);
        Assert.Equal("2031 draft opened. Alex picks first.", result.Detail);
        Assert.Equal(1, DraftRules.State(result.Season).Next?.Overall);
    }

    [Fact]
    public void Opening_needs_the_AFL_lists_and_only_happens_once()
    {
        var error = Assert.Throws<CommandException>(() => new OpenDraft().Apply(TestSeason.Setup() with { Players = [] }));
        Assert.Equal("Import the AFL lists before the draft.", error.Message);
        Assert.Throws<CommandException>(() => new OpenDraft().Apply(TestSeason.Drafting()));
    }

    [Fact]
    public void A_pick_goes_on_the_list_as_that_rounds_pick_and_moves_the_clock_on()
    {
        var season = TestSeason.Drafting(5, 3);
        var player = ListRules.AvailablePlayers(season)[5];

        var result = new MakePick("casey", player).Apply(season);

        Assert.Equal(new ListEntry("2", player.Player, player.Club, false), result.Season.Lists["casey"][^1]);
        Assert.Equal($"Pick 6 (round 2): Casey took {player.Player} ({player.Club})", result.Detail);
        Assert.Equal(new DraftSlot(7, 2, "billie"), DraftRules.State(result.Season).Next);
    }

    [Fact]
    public void Only_the_coach_on_the_clock_picks_and_only_from_whoever_is_left()
    {
        var season = TestSeason.Drafting(1);
        var taken = season.Lists["alex"][0];

        Assert.Equal("It's Billie's pick.", Assert.Throws<CommandException>(() => new MakePick("casey", ListRules.AvailablePlayers(season)[0]).Apply(season)).Message);
        Assert.Equal($"{taken.Player} is already on Alex's list.", Assert.Throws<CommandException>(() => new MakePick("billie", new PoolPlayer(taken.Player, taken.Club)).Apply(season)).Message);
        Assert.Contains("isn't in this season's AFL lists", Assert.Throws<CommandException>(() => new MakePick("billie", new PoolPlayer("Nobody", "GEE")).Apply(season)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void The_last_pick_ends_the_draft()
    {
        var season = TestSeason.Drafting(7, 2);

        var result = new MakePick("alex", ListRules.AvailablePlayers(season)[0]).Apply(season);

        Assert.Equal(SeasonStatus.InSeason, result.Season.Status);
        Assert.EndsWith("The draft is complete.", result.Detail, StringComparison.Ordinal);
        Assert.Null(DraftRules.State(result.Season).Next);
    }

    [Fact]
    public void Undo_takes_back_the_last_pick()
    {
        var season = TestSeason.Drafting(6, 3);
        var last = DraftRules.State(season).Picks[^1];

        var result = new UndoPick().Apply(season);

        Assert.Equal(5, DraftRules.State(result.Season).Picks.Count);
        Assert.Equal(new DraftSlot(6, 2, last.CoachId), DraftRules.State(result.Season).Next);
        Assert.Equal($"Pick 6 undone: {last.Player} is back in the pool", result.Detail);
    }

    [Fact]
    public void Undo_reopens_a_draft_that_just_finished_but_not_one_already_being_played()
    {
        var done = TestSeason.Drafting(8, 2);
        Assert.Equal(SeasonStatus.InSeason, done.Status);
        Assert.Equal(SeasonStatus.Drafting, new UndoPick().Apply(done).Season.Status);

        Assert.Throws<CommandException>(() => new UndoPick().Apply(TestSeason.Build()));
        Assert.Equal("No picks have been made yet.", Assert.Throws<CommandException>(() => new UndoPick().Apply(TestSeason.Drafting())).Message);
    }

    [Fact]
    public void Reset_clears_every_pick_and_goes_back_to_setting_up()
    {
        var season = TestSeason.Drafting(6, 3);

        var result = new ResetDraft().Apply(season);

        Assert.Equal(SeasonStatus.Setup, result.Season.Status);
        Assert.Empty(DraftRules.State(result.Season).Picks);
        Assert.Equal(season.Lists.Keys, result.Season.Lists.Keys);
        Assert.Same(season.Coaches, result.Season.Coaches);
        Assert.Same(season.Rounds, result.Season.Rounds);
        Assert.Equal(AuditAction.Draft, result.Action);
        Assert.Equal("Draft reset: 6 picks cleared, back to setting up", result.Detail);
        Assert.Equal(SeasonStatus.Drafting, new OpenDraft().Apply(result.Season).Season.Status);
    }

    [Fact]
    public void Reset_also_clears_named_teams_but_keeps_the_fixture()
    {
        var season = Unplayed(TestSeason.Build());

        var result = new ResetDraft().Apply(season);

        Assert.All(result.Season.Lists.Values, Assert.Empty);
        Assert.Equal(season.Rounds.Select(r => r.Number), result.Season.Rounds.Select(r => r.Number));
        Assert.All(result.Season.Rounds.SelectMany(r => r.Matches), m => Assert.Empty(m.HomeLineup.Concat(m.AwayLineup)));
        Assert.Matches(@"^Draft reset: 80 picks(, \d+ list changes?)? and \d+ named teams cleared, back to setting up$", result.Detail);
    }

    [Fact]
    public void Reset_is_refused_once_a_round_has_a_score()
    {
        Assert.Equal(
            "Round 1 has scores: the draft can't be reset once the season is being played.",
            Assert.Throws<CommandException>(() => new ResetDraft().Apply(TestSeason.Build())).Message);
        Assert.Equal("There are no draft picks to clear.", Assert.Throws<CommandException>(() => new ResetDraft().Apply(TestSeason.Setup(3))).Message);
    }

    [Fact]
    public void Reset_takes_an_open_draft_with_no_picks_back_to_setting_up()
    {
        var result = new ResetDraft().Apply(TestSeason.Drafting());
        Assert.Equal(SeasonStatus.Setup, result.Season.Status);
        Assert.Equal("Draft reset: no picks made, back to setting up", result.Detail);

        // Every pick undone one by one leaves the same state.
        var undone = new UndoPick().Apply(TestSeason.Drafting(1)).Season;
        Assert.Equal(SeasonStatus.Setup, new ResetDraft().Apply(undone).Season.Status);
    }

    [Fact]
    public void A_draft_finished_without_a_fixture_can_still_get_one()
    {
        var done = TestSeason.Drafting(8, 2);
        Assert.Equal(SeasonStatus.InSeason, done.Status);

        Assert.Equal(6, new MakeFixture(6).Apply(done).Season.Rounds.Count);
        Assert.Throws<CommandException>(() => new MakeFixture(6).Apply(TestSeason.Build()));
    }

    private static Season Unplayed(Season season) => season with
    {
        Rounds = [.. season.Rounds.Select(r => r with
        {
            Matches = [.. r.Matches.Select(m => m with
            {
                HomeLineup = [.. m.HomeLineup.Select(s => s with { Points = null })],
                AwayLineup = [.. m.AwayLineup.Select(s => s with { Points = null })],
            })],
        })],
    };

    [Fact]
    public void The_board_of_an_imported_season_is_rebuilt_from_its_lists()
    {
        var state = DraftRules.State(TestSeason.Build());

        Assert.Equal(80, state.Picks.Count);
        Assert.Null(state.Next);
        Assert.Equal(new DraftPick(1, 1, "alex", "Player 1", "COL"), state.Picks[0]);
    }

    [Fact]
    public void A_planned_position_needs_a_player_in_the_pool_and_a_position_teams_have()
    {
        var season = TestSeason.Setup();
        season = season with { Settings = season.Settings with { Slots = [SlotCode.F, SlotCode.M] } };
        var player = season.Players[0];

        PlannedPositionRules.Check(season, new PlannedPosition(player.Player, player.Club, SlotCode.F));
        Assert.Throws<CommandException>(() => PlannedPositionRules.Check(season, new PlannedPosition("Nobody", player.Club, SlotCode.F)));
        Assert.Throws<CommandException>(() => PlannedPositionRules.Check(season, new PlannedPosition(player.Player, player.Club, SlotCode.R)));
    }

    [Fact]
    public void A_jotting_change_leaves_the_rest_alone_and_nothing_left_is_not_kept()
    {
        var wish = JottingRules.Apply(null, new JottingChange("A", "ADE", Wished: true, Rank: 2));
        var noted = JottingRules.Apply(wish, new JottingChange("A", "ADE", Note: "Quick", Positions: [SlotCode.F, SlotCode.F]));

        Assert.NotNull(noted);
        Assert.Equal(("Quick", true, 2d), (noted.Note, noted.Wished, noted.Rank));
        Assert.Equal([SlotCode.F], noted.Positions);
        Assert.NotNull(JottingRules.Apply(noted, new JottingChange("A", "ADE", Wished: false)));
        Assert.Null(JottingRules.Apply(wish, new JottingChange("A", "ADE", Wished: false)));
        Assert.Null(JottingRules.Apply(null, new JottingChange("A", "ADE", Rank: 3)));
    }

    [Fact]
    public void Jotting_changes_must_fit()
    {
        JottingRules.Check([new JottingChange("Not in the pool", null, new string('x', 200))]);
        Assert.Throws<CommandException>(() => JottingRules.Check([new JottingChange("A", null, new string('x', 201))]));
        Assert.Throws<CommandException>(() => JottingRules.Check([new JottingChange(" ")]));
        Assert.Throws<CommandException>(() => JottingRules.Check([null!]));
        Assert.Throws<CommandException>(() => JottingRules.Check([.. Enumerable.Repeat(new JottingChange("A"), 1001)]));
    }
}
