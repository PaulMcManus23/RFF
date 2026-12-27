using Rff.Domain.Commands;
using Rff.Domain.Lineups;
using Rff.Domain.Players;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

public class LineupRulesTests
{
    // Every team in rounds 1–3 is named from the coach's own list (slot i = pick i + 1), and round 4 is
    // still to come: casey, drew and billie have named teams, alex hasn't.
    private static readonly Season Season = Upcoming(WithListTeams(Build()));

    /// <summary>When teams are sent in these tests. The test season's rounds have no lockout times.</summary>
    private static readonly DateTimeOffset Now = new(2030, 4, 2, 9, 0, 0, TimeSpan.Zero);

    private static Season WithListTeams(Season season) => season with
    {
        Rounds = [.. season.Rounds.Select(r => r with
        {
            Matches = [.. r.Matches.Select(m => m with { HomeLineup = FromList(season, m.Home, m.HomeLineup), AwayLineup = FromList(season, m.Away!, m.AwayLineup) })],
        })],
    };

    private static List<Slot> FromList(Season season, string coach, IReadOnlyList<Slot> slots) =>
        [.. slots.Select((s, i) => s with { Player = season.Lists[coach][i].Player, Club = season.Lists[coach][i].Club })];

    private static Season Upcoming(Season season)
    {
        List<Slot> Unscored(string coach) => coach == "alex" ? [.. Slots.Select(p => new Slot(p, "", null, null))] : FromList(season, coach, Team());
        var round4 = Regular(4, new Match("alex", "billie", Unscored("alex"), Unscored("billie")), new Match("casey", "drew", Unscored("casey"), Unscored("drew")));
        return season with { Rounds = [.. season.Rounds, round4] };
    }

    private static List<PoolPlayer?> Picks(string coach, int count = 12) =>
        [.. LineupRules.EligiblePlayers(Season, coach, 4).Take(count).Select(p => new PoolPlayer(p.Player, p.Club))];

    [Fact]
    public void Teams_are_open_until_the_round_locks_or_scores_come_in()
    {
        Assert.True(LineupRules.IsOpenForTeams(Season, 4, Now));
        Assert.False(LineupRules.IsOpenForTeams(Season, 3, Now));
        Assert.False(LineupRules.IsOpenForTeams(Season with { LockedRounds = [4] }, 4, Now));
    }

    [Fact]
    public void The_default_is_last_rounds_team_without_scores_or_delisted_players()
    {
        var team = LineupRules.DefaultLineup(Season, 4, "alex");
        Assert.Equal(3, team.From);
        Assert.All(team.Slots, s => Assert.Null(s.Points));
        // Alex's picks 3 and 4 have been delisted, so slots 2 and 3 are left for the coach to fill.
        Assert.Equal(["", ""], team.Slots.Skip(2).Take(2).Select(s => s.Player));
        Assert.Equal(Season.Lists["alex"][0].Player, team.Slots[0].Player);
    }

    [Fact]
    public void A_coach_who_names_no_team_plays_the_default_and_scores_count_against_it()
    {
        var round = Season.Rounds.Single(r => r.Number == 4);
        Assert.False(LineupRules.IsNamed(LineupRules.LineupOf(round, "alex")));
        Assert.Equal(LineupRules.DefaultLineup(Season, 4, "alex").Slots, LineupRules.EffectiveLineup(Season, round, "alex"));

        var result = new SaveScores(4, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 50 }]).Apply(Season);
        var alex = LineupRules.LineupOf(result.Season.Rounds.Single(r => r.Number == 4), "alex")!;
        Assert.Equal((Season.Lists["alex"][0].Player, 50), (alex[0].Player, alex[0].Points));
        Assert.Equal("Round 4: 1 score updated, 1 team carried over", result.Detail);
    }

    [Fact]
    public void Names_a_team_from_the_coachs_eligible_list()
    {
        var picks = Picks("alex");
        var result = new SubmitLineup(4, "alex", picks).Apply(Season, Now);
        var named = LineupRules.LineupOf(result.Season.Rounds.Single(r => r.Number == 4), "alex")!;
        Assert.Equal(picks.Select(p => p!.Player), named.Select(s => s.Player));
        Assert.Equal((AuditAction.Lineup, "Alex: team named for round 4"), (result.Action, result.Detail));
    }

    [Fact]
    public void Emergencies_may_be_left_blank() =>
        new SubmitLineup(4, "alex", [.. Picks("alex", 8), null, null, null, null]).Apply(Season, Now);

    [Fact]
    public void Refuses_players_off_the_list_doubles_gaps_and_locked_rounds()
    {
        var own = Picks("alex");
        var theirs = new PoolPlayer(Season.Lists["billie"][0].Player, Season.Lists["billie"][0].Club);
        Assert.Contains("isn't on your list", Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", [theirs, .. own.Skip(1)]).Apply(Season, Now)).Message, StringComparison.Ordinal);
        Assert.Contains("twice", Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", [own[0], own[0], .. own.Skip(2)]).Apply(Season, Now)).Message, StringComparison.Ordinal);
        Assert.Contains("every starting position", Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", [null, .. own.Skip(1)]).Apply(Season, Now)).Message, StringComparison.Ordinal);
        Assert.Contains("locked", Assert.Throws<CommandException>(() => new SubmitLineup(3, "alex", own).Apply(Season, Now)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_player_whose_club_has_a_bye_cannot_be_named_even_by_an_override()
    {
        var own = Picks("alex");
        var club = own[0]!.Club!;
        var season = Season with { AflByes = new Dictionary<int, IReadOnlyList<string>> { [4] = [club] } };
        var name = AflImport.Clubs[club];

        foreach (var overriding in new[] { false, true })
        {
            var refused = Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", own, Override: overriding).Apply(season, Now));
            Assert.Equal($"{own[0]!.Player} can't play in round 4: {name} have a bye.", refused.Message);
        }

        var playing = season.Lists["alex"].Where(p => p.Delisted != true && p.Club != club).Take(12).Select(p => new PoolPlayer(p.Player, p.Club));
        new SubmitLineup(4, "alex", [.. playing]).Apply(season, Now);
    }

    [Fact]
    public void A_carried_over_team_keeps_players_with_a_bye_so_they_are_back_next_round()
    {
        var expected = LineupRules.DefaultLineup(Season, 4, "alex").Slots;
        var byes = Season with { AflByes = new Dictionary<int, IReadOnlyList<string>> { [4] = [expected[0].Club!] } };

        Assert.Equal(expected, LineupRules.DefaultLineup(byes, 4, "alex").Slots);
        var carried = LineupRules.CarryOver(byes, 4).Season;
        Assert.Equal(expected.Select(s => s.Player), LineupRules.LineupOf(carried.Rounds.Single(r => r.Number == 4), "alex")!.Select(s => s.Player));
    }

    [Fact]
    public void An_admin_override_never_names_a_team_in_a_locked_or_scored_round()
    {
        var own = Picks("alex");

        // Round 3 has its scores in: naming a team would wipe alex's.
        var scored = Assert.Throws<CommandException>(() => new SubmitLineup(3, "alex", own, Override: true).Apply(Season, Now));
        var locked = Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", own, Override: true).Apply(Season with { LockedRounds = [4] }, Now));

        Assert.Equal("Teams for round 3 can't change: its scores are in, and naming a team would clear them.", scored.Message);
        Assert.Equal("Teams for round 4 can't change: the round is locked.", locked.Message);
    }

    [Fact]
    public void Teams_lock_at_the_rounds_lockout_time()
    {
        var locksAt = new DateTimeOffset(2030, 4, 4, 19, 40, 0, TimeSpan.FromHours(11));
        var season = Season with { Rounds = [.. Season.Rounds.Select(r => r.Number == 4 ? r with { LocksAt = locksAt } : r)] };
        Assert.True(LineupRules.IsOpenForTeams(season, 4, locksAt.AddSeconds(-1)));
        Assert.False(LineupRules.IsOpenForTeams(season, 4, locksAt));

        var late = locksAt.AddMinutes(5);
        Assert.Contains("locked", Assert.Throws<CommandException>(() => new SubmitLineup(4, "alex", Picks("alex")).Apply(season, late)).Message, StringComparison.Ordinal);
        Assert.Contains("admin override", new SubmitLineup(4, "alex", Picks("alex"), Override: true).Apply(season, late).Detail, StringComparison.Ordinal);
    }

    [Fact]
    public void The_runner_hands_a_team_the_time_it_was_sent()
    {
        var locksAt = new DateTimeOffset(2030, 4, 4, 8, 40, 0, TimeSpan.Zero);
        var season = Season with { Rounds = [.. Season.Rounds.Select(r => r.Number == 4 ? r with { LocksAt = locksAt } : r)] };
        var command = new SubmitLineup(4, "alex", Picks("alex"));
        Assert.Equal(AuditAction.Lineup, SeasonCommandRunner.Run(season, command, "Alex", locksAt.AddMinutes(-1)).Audit[0].Action);
        Assert.Throws<CommandException>(() => SeasonCommandRunner.Run(season, command, "Alex", locksAt));
        Assert.Throws<InvalidOperationException>(() => ((ISeasonCommand)command).Apply(season));
    }
}
