using System.Globalization;
using Rff.Domain.Finals;
using Rff.Domain.Scoring;

namespace Rff.Domain.Fixtures;

// The draw. A season started in the app has no rounds until an admin makes its fixture, and its
// finals are scheduled a week at a time once the ladder (or the week before) settles who plays.
// Mirrors apps/web/src/lib/rff/fixture.ts.

public static class SeasonStatuses
{
    /// <summary>Being played, or played out: the season has started.</summary>
    public static bool IsUnderWay(this SeasonStatus status) => status is SeasonStatus.InSeason or SeasonStatus.Finals or SeasonStatus.Complete;
}

public static class Fixture
{
    /// <summary>The most regular-season rounds a fixture can have.</summary>
    public const int MaxRounds = 40;

    /// <summary>
    /// A round robin (circle method): the first coach stays put and the rest rotate, so everyone
    /// plays everyone once every <c>coaches - 1</c> rounds. The first coach swaps home and away
    /// every other round, and each repeat of the cycle swaps every game, so home games even out.
    /// An odd number of coaches adds an empty place to the circle. Whoever meets it has a bye, listed
    /// last in the round, so everyone has one bye every cycle of <c>coaches</c> rounds.
    /// </summary>
    public static IReadOnlyList<Round> RoundRobin(IReadOnlyList<string> coachIds, int rounds)
    {
        List<string?> places = [.. coachIds];
        if (places.Count % 2 == 1)
        {
            places.Add(null);
        }

        var n = places.Count;
        var fixedCoach = places[0];
        var rest = places.Skip(1).ToList();
        return [.. Enumerable.Range(0, rounds).Select(r =>
        {
            var cycle = r / (n - 1);
            var turn = r % (n - 1);
            List<string?> order = [fixedCoach, .. rest.Skip(rest.Count - turn), .. rest.Take(rest.Count - turn)];
            var matches = Enumerable.Range(0, n / 2).Select(i =>
            {
                var swap = (i == 0 && turn % 2 == 1) != (cycle % 2 == 1);
                var (home, away) = (order[i], order[n - 1 - i]);
                return (home, away) switch
                {
                    ({ } h, { } a) => swap ? Game(a, h) : Game(h, a),
                    _ => Game((home ?? away)!, null),
                };
            });
            return new Round(r + 1, Stage.Regular, Invariant($"Round {r + 1}"), [.. matches.OrderBy(m => m.IsBye)]);
        })];
    }

    /// <summary>A game, or a bye, with no teams named yet.</summary>
    public static Match Game(string home, string? away) => new(home, away, [], []);

    /// <summary>The finals week to schedule next, or null when they are all scheduled.</summary>
    /// <exception cref="CommandException">The season's finals format isn't available.</exception>
    public static Stage? NextFinalsStage(Season season)
    {
        var scheduled = season.Rounds.Select(r => r.Stage).ToHashSet();
        return FinalsFormats.For(season.Settings.FinalsFormat).Stages.Where(s => !scheduled.Contains(s)).Cast<Stage?>().FirstOrDefault();
    }

    public static string DefaultName(Stage stage) => stage switch
    {
        Stage.Finals1 => "Finals week 1",
        Stage.Finals2 => "Finals week 2",
        Stage.Prelim => "Preliminary final",
        Stage.Grand => "Grand final",
        _ => stage.ToString(),
    };

    /// <summary>The AFL round a round is played in: its own number unless an admin says otherwise.</summary>
    public static int AflRoundOf(Round round) => round.AflRound ?? round.Number;

    /// <summary>The first regular-season round that still has a game without a result, if any.</summary>
    public static Round? UnfinishedRound(Season season) =>
        season.Rounds.FirstOrDefault(r => r.Stage == Stage.Regular && r.Matches.Any(m => !Results.Of(m, season.Settings.TeamScoring).Complete));

    /// <summary>Whether the fixture can no longer be remade: the season is under way and has rounds.</summary>
    public static bool IsFixed(Season season) => season.Status.IsUnderWay() && season.Rounds.Count > 0;

    internal static string Invariant(FormattableString text) => text.ToString(CultureInfo.InvariantCulture);
}

/// <summary>
/// Makes (or remakes) the regular-season fixture. Only before the season starts: after that, teams
/// and scores hang off it. A season whose draft finished without a fixture can still get one.
/// </summary>
public sealed record MakeFixture(int Rounds) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        if (Fixture.IsFixed(season))
        {
            throw new CommandException(Fixture.Invariant($"The {season.Year} fixture is fixed: the season has started."));
        }

        if (Rounds is < 1 or > Fixture.MaxRounds)
        {
            throw new CommandException(Fixture.Invariant($"A fixture has between 1 and {Fixture.MaxRounds} rounds."));
        }

        var n = season.Coaches.Count;
        if (n < 2)
        {
            throw new CommandException(Fixture.Invariant($"A fixture needs at least 2 coaches; {season.Year} has {n}."));
        }

        var rounds = Fixture.RoundRobin([.. season.Coaches.Select(c => c.Id)], Rounds);
        return new(season with { Rounds = rounds }, AuditAction.Fixture, Fixture.Invariant($"{season.Year} fixture made: {Rounds} rounds"));
    }
}

/// <summary>
/// Schedules the next finals week from the ladder and the finals already played. The first one
/// also moves the season to finals. <see cref="Name"/> defaults to the week's usual name.
/// </summary>
public sealed record ScheduleFinals(string? Name = null) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        if (season.Status is not (SeasonStatus.InSeason or SeasonStatus.Finals))
        {
            throw new CommandException(Fixture.Invariant($"Finals are scheduled once the season is under way; {season.Year} isn't."));
        }

        if (!season.Rounds.Any(r => r.Stage == Stage.Regular))
        {
            throw new CommandException(Fixture.Invariant($"{season.Year} has no fixture yet."));
        }

        if (Fixture.UnfinishedRound(season) is { } unfinished)
        {
            throw new CommandException($"{unfinished.Name} isn't finished: every game needs a result before the finals.");
        }

        var stage = Fixture.NextFinalsStage(season)
            ?? throw new CommandException(Fixture.Invariant($"The {season.Year} finals are all scheduled."));
        var pairings = FinalsFormats.For(season.Settings.FinalsFormat).Pairings(season, stage);
        var round = new Round(
            season.Rounds.Max(r => r.Number) + 1,
            stage,
            string.IsNullOrWhiteSpace(Name) ? Fixture.DefaultName(stage) : Name.Trim(),
            [.. pairings.Select(p => Fixture.Game(p.Home, p.Away))]);
        return new(season with { Status = SeasonStatus.Finals, Rounds = [.. season.Rounds, round] }, AuditAction.Fixture, $"{round.Name} scheduled");
    }
}

/// <summary>The AFL round an RFF round is played in, and when its teams lock. A null <see cref="LocksAt"/> clears the lockout.</summary>
public sealed record Lockout(int Round, int AflRound, DateTimeOffset? LocksAt = null);

/// <summary>
/// Sets when teams lock for some rounds: the first bounce of the AFL round each is played in.
/// Rounds left out keep what they had (and stay the same objects, so the store leaves them be).
/// </summary>
public sealed record SetLockouts(IReadOnlyList<Lockout> Lockouts) : ISeasonCommand
{
    /// <summary>The earliest and latest AFL round (the AFL's Opening Round is round 0).</summary>
    public const int FirstAflRound = 0;

    public const int LastAflRound = 30;

    public CommandResult Apply(Season season)
    {
        if (Lockouts.Count == 0)
        {
            throw new CommandException("No rounds to set.");
        }

        var byRound = new Dictionary<int, Lockout>();
        foreach (var l in Lockouts)
        {
            if (!season.Rounds.Any(r => r.Number == l.Round))
            {
                throw new CommandException(Fixture.Invariant($"{season.Year} has no round {l.Round}."));
            }

            if (l.AflRound is < FirstAflRound or > LastAflRound)
            {
                throw new CommandException(Fixture.Invariant($"An AFL round is between {FirstAflRound} and {LastAflRound}."));
            }

            if (!byRound.TryAdd(l.Round, l))
            {
                throw new CommandException(Fixture.Invariant($"Round {l.Round} is listed twice."));
            }
        }

        IReadOnlyList<Round> rounds = [.. season.Rounds.Select(r => byRound.TryGetValue(r.Number, out var l)
            ? r with { AflRound = l.AflRound == r.Number ? null : l.AflRound, LocksAt = l.LocksAt?.ToUniversalTime() }
            : r)];
        var only = Lockouts[0];
        var detail = Lockouts.Count > 1
            ? Fixture.Invariant($"Lockouts set for {Lockouts.Count} rounds")
            : Fixture.Invariant($"{season.Rounds.First(r => r.Number == only.Round).Name}: {(only.LocksAt is null ? "lockout cleared" : "lockout set")} (AFL round {only.AflRound})");
        return new(season with { Rounds = rounds }, AuditAction.Fixture, detail);
    }
}
