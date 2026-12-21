using Rff.Domain.Commands;
using Rff.Domain.Fixtures;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

public class FixtureTests
{
    private static readonly string[] Eight = ["a", "b", "c", "d", "e", "f", "g", "h"];

    private static string Pair(Match m) => string.Join('-', new[] { m.Home, m.Away }.Order(StringComparer.Ordinal));

    [Fact]
    public void Everyone_plays_everyone_once_every_cycle()
    {
        var rounds = Fixture.RoundRobin(Eight, 21);
        for (var cycle = 0; cycle < 3; cycle++)
        {
            var games = rounds.Skip(cycle * 7).Take(7).SelectMany(r => r.Matches).Select(Pair);
            Assert.Equal(28, games.Distinct().Count());
        }
    }

    [Fact]
    public void Every_coach_has_one_game_a_round_and_home_games_even_out()
    {
        var rounds = Fixture.RoundRobin(Eight, 14);
        Assert.All(rounds, r => Assert.Equal(Eight, r.Matches.SelectMany(m => new[] { m.Home, m.Away }).Order(StringComparer.Ordinal)));
        Assert.All(Eight, id => Assert.Equal(7, rounds.Count(r => r.Matches.Any(m => m.Home == id))));
    }

    [Fact]
    public void It_matches_the_web_apps_draw()
    {
        // The same circle as apps/web/src/lib/rff/fixture.ts (checked there too), so both sides make the same fixture.
        var rounds = Fixture.RoundRobin(Eight, 2);
        Assert.Equal(["a-h", "b-g", "c-f", "d-e"], rounds[0].Matches.Select(m => $"{m.Home}-{m.Away}"));
        Assert.Equal(["g-a", "h-f", "b-e", "c-d"], rounds[1].Matches.Select(m => $"{m.Home}-{m.Away}"));
        Assert.Equal(new Round(1, Stage.Regular, "Round 1", rounds[0].Matches), rounds[0]);
        Assert.Empty(rounds[0].Matches[0].HomeLineup);
    }

    [Fact]
    public void An_odd_number_of_coaches_have_a_bye_each_every_cycle()
    {
        var seven = Eight[..7];
        var rounds = Fixture.RoundRobin(seven, 14);
        Assert.All(rounds, r => Assert.Equal(seven, r.Matches.SelectMany(m => m.Coaches).Order(StringComparer.Ordinal)));
        Assert.All(rounds, r => Assert.Equal([false, false, false, true], r.Matches.Select(m => m.IsBye)));
        Assert.All(rounds.Chunk(7), cycle =>
        {
            var games = cycle.SelectMany(r => r.Matches).ToLookup(m => m.IsBye);
            Assert.Equal(seven, games[true].Select(m => m.Home).Order(StringComparer.Ordinal));
            Assert.Equal(21, games[false].Select(Pair).Distinct().Count());
        });
        Assert.All(seven, id => Assert.Equal(6, rounds.SelectMany(r => r.Matches).Count(m => m.Home == id && !m.IsBye)));
    }

    [Fact]
    public void The_draw_with_byes_matches_the_web_apps()
    {
        var rounds = Fixture.RoundRobin(Eight[..5], 3).Select(r => string.Join(' ', r.Matches.Select(m => $"{m.Home}-{m.Away ?? "bye"}")));
        Assert.Equal(["b-e c-d a-bye", "e-a b-c d-bye", "a-d e-c b-bye"], rounds);
    }

    [Fact]
    public void The_fixture_is_made_before_the_season_starts_and_can_be_remade()
    {
        var result = new MakeFixture(6).Apply(Setup());

        Assert.Equal(6, result.Season.Rounds.Count);
        Assert.Equal(AuditAction.Fixture, result.Action);
        Assert.Equal("2031 fixture made: 6 rounds", result.Detail);
        Assert.Equal(3, new MakeFixture(3).Apply(result.Season).Season.Rounds.Count);
    }

    [Fact]
    public void The_fixture_is_fixed_once_the_season_starts() =>
        Assert.Contains("fixed", Assert.Throws<CommandException>(() => new MakeFixture(6).Apply(Build())).Message, StringComparison.Ordinal);

    [Theory]
    [InlineData(0)]
    [InlineData(41)]
    public void A_fixture_has_a_sensible_number_of_rounds(int rounds) =>
        Assert.Throws<CommandException>(() => new MakeFixture(rounds).Apply(Setup()));

    [Fact]
    public void A_fixture_needs_two_coaches()
    {
        var season = Setup() with { Coaches = [.. Setup().Coaches.Take(1)] };
        Assert.Equal("A fixture needs at least 2 coaches; 2031 has 1.", Assert.Throws<CommandException>(() => new MakeFixture(6).Apply(season)).Message);
    }

    [Fact]
    public void A_season_cannot_start_without_a_fixture()
    {
        var setup = Setup();
        Assert.Contains("without a fixture", Assert.Throws<CommandException>(() => new SaveSettings(setup.Settings, SeasonStatus.InSeason).Apply(setup)).Message, StringComparison.Ordinal);
        var made = new MakeFixture(6).Apply(setup).Season;
        Assert.Equal(SeasonStatus.InSeason, new SaveSettings(setup.Settings, SeasonStatus.InSeason).Apply(made).Season.Status);
    }

    [Fact]
    public void Week_one_comes_from_the_ladder_and_starts_the_finals()
    {
        var result = new ScheduleFinals().Apply(Build());

        var week1 = result.Season.Rounds[^1];
        Assert.Equal((4, Stage.Finals1, "Finals week 1"), (week1.Number, week1.Stage, week1.Name));
        Assert.Equal(["alex-casey", "billie-drew"], week1.Matches.Select(m => $"{m.Home}-{m.Away}"));
        Assert.Equal(SeasonStatus.Finals, result.Season.Status);
        Assert.Equal((AuditAction.Fixture, "Finals week 1 scheduled"), (result.Action, result.Detail));
    }

    [Fact]
    public void Finals_wait_for_every_regular_game()
    {
        var season = Build();
        season = season with { Rounds = [.. season.Rounds, Regular(4, new Match("alex", "billie", [], []), new Match("casey", "drew", [], []))] };
        Assert.Equal(
            "Round 4 isn't finished: every game needs a result before the finals.",
            Assert.Throws<CommandException>(() => new ScheduleFinals().Apply(season)).Message);
    }

    [Fact]
    public void The_next_week_waits_for_the_week_before_and_takes_a_name()
    {
        var season = new ScheduleFinals().Apply(Build()).Season;
        Assert.Throws<CommandException>(() => new ScheduleFinals().Apply(season));

        season = season with { Rounds = [.. season.Rounds.SkipLast(1), new Round(4, Stage.Finals1, "Finals week 1", [Game("alex", 9, "casey", 10), Game("billie", 10, "drew", 9)])] };
        var prelim = new ScheduleFinals("  The prelim ").Apply(season).Season.Rounds[^1];

        Assert.Equal((5, Stage.Prelim, "The prelim"), (prelim.Number, prelim.Stage, prelim.Name));
        Assert.Equal(["alex-billie"], prelim.Matches.Select(m => $"{m.Home}-{m.Away}"));
    }

    [Fact]
    public void Finals_stop_once_every_week_is_scheduled()
    {
        var season = Build().WithFinals(
            new Round(4, Stage.Finals1, "Finals week 1", [Game("alex", 9, "casey", 10), Game("billie", 10, "drew", 9)]),
            new Round(5, Stage.Prelim, "Preliminary final", [Game("alex", 9, "billie", 10)]),
            new Round(6, Stage.Grand, "Grand final", [Game("casey", 10, "billie", 9)])) with
        { Status = SeasonStatus.Finals };
        Assert.Null(Fixture.NextFinalsStage(season));
        Assert.Contains("all scheduled", Assert.Throws<CommandException>(() => new ScheduleFinals().Apply(season)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Finals_are_only_scheduled_during_the_season() =>
        Assert.Throws<CommandException>(() => new ScheduleFinals().Apply(Build() with { Status = SeasonStatus.Drafting }));

    private static readonly DateTimeOffset FirstBounce = new(2031, 3, 13, 19, 40, 0, TimeSpan.FromHours(11));

    [Fact]
    public void Lockouts_set_each_rounds_AFL_round_and_first_bounce_and_leave_the_rest()
    {
        var made = new MakeFixture(6).Apply(Setup()).Season;
        var result = new SetLockouts([new Lockout(1, 1, FirstBounce), new Lockout(2, 3, null)]).Apply(made);

        Assert.Equal(FirstBounce, result.Season.Rounds[0].LocksAt);
        Assert.Equal(TimeSpan.Zero, result.Season.Rounds[0].LocksAt!.Value.Offset);
        Assert.Null(result.Season.Rounds[0].AflRound);
        Assert.Equal(3, Fixture.AflRoundOf(result.Season.Rounds[1]));
        Assert.Null(result.Season.Rounds[1].LocksAt);
        Assert.Same(made.Rounds[2], result.Season.Rounds[2]);
        Assert.Equal((AuditAction.Fixture, "Lockouts set for 2 rounds"), (result.Action, result.Detail));
    }

    [Fact]
    public void A_lockout_for_one_round_says_what_changed()
    {
        var made = new MakeFixture(6).Apply(Setup()).Season;
        var set = new SetLockouts([new Lockout(4, 4, FirstBounce)]).Apply(made);
        Assert.Equal("Round 4: lockout set (AFL round 4)", set.Detail);
        var cleared = new SetLockouts([new Lockout(4, 4, null)]).Apply(set.Season);
        Assert.Null(cleared.Season.Rounds[3].LocksAt);
        Assert.Equal("Round 4: lockout cleared (AFL round 4)", cleared.Detail);
    }

    [Theory]
    [InlineData(30, 30, "no round 30")]
    [InlineData(1, 31, "between 0 and 30")]
    [InlineData(1, -1, "between 0 and 30")]
    public void Lockouts_refuse_missing_rounds_and_bad_AFL_rounds(int round, int aflRound, string message)
    {
        var made = new MakeFixture(6).Apply(Setup()).Season;
        Assert.Contains(message, Assert.Throws<CommandException>(() => new SetLockouts([new Lockout(round, aflRound, null)]).Apply(made)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Lockouts_refuse_nothing_and_doubles()
    {
        var made = new MakeFixture(6).Apply(Setup()).Season;
        Assert.Throws<CommandException>(() => new SetLockouts([]).Apply(made));
        Assert.Contains("twice", Assert.Throws<CommandException>(() => new SetLockouts([new Lockout(1, 1, null), new Lockout(1, 1, null)]).Apply(made)).Message, StringComparison.Ordinal);
    }
}
