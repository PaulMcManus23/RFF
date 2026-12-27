using Rff.Domain.Commands;
using Rff.Domain.Fixtures;
using Rff.Domain.Lists;
using Rff.Domain.Players;

namespace Rff.Domain.Lineups;

public sealed record Seat(int Match, MatchSide Side);

/// <summary>The team a coach plays if they name none, and the round it came from.</summary>
public sealed record DefaultTeam(IReadOnlyList<Slot> Slots, int? From);

/// <summary>
/// Naming a team for a round (rule 2.6). A coach picks from their own active list; a coach who
/// doesn't name a team plays the last team they named, which is also where picking starts.
/// </summary>
public static class LineupRules
{
    public static Seat? SeatOf(Round round, string coachId)
    {
        for (var i = 0; i < round.Matches.Count; i++)
        {
            if (round.Matches[i].Home == coachId)
            {
                return new Seat(i, MatchSide.Home);
            }

            if (round.Matches[i].Away == coachId)
            {
                return new Seat(i, MatchSide.Away);
            }
        }

        return null;
    }

    public static IReadOnlyList<Slot>? LineupOf(Round round, string coachId) =>
        SeatOf(round, coachId) is { } seat
            ? seat.Side == MatchSide.Home ? round.Matches[seat.Match].HomeLineup : round.Matches[seat.Match].AwayLineup
            : null;

    /// <summary>A team is named once any slot has a player.</summary>
    public static bool IsNamed(IReadOnlyList<Slot>? slots) => slots?.Any(s => s.Player.Length > 0) == true;

    /// <summary>Players a coach may name: on their list, not delisted, and (for changes) in from that round.</summary>
    public static IReadOnlyList<ListEntry> EligiblePlayers(Season season, string coachId, int round) =>
        [.. ListRules.ListOf(season, coachId).Where(p => p.Delisted != true && (p.FromRound ?? 0) <= round)];

    /// <summary>Teams lock at the round's lockout time (the AFL round's first bounce), if it has one.</summary>
    public static bool IsPastLockout(Round round, DateTimeOffset now) => round.LocksAt is { } locksAt && now >= locksAt;

    /// <summary>Teams can be named until the round's lockout time, until it's locked, or until its first score is in.</summary>
    public static bool IsOpenForTeams(Season season, int round, DateTimeOffset now)
    {
        var r = season.Rounds.FirstOrDefault(x => x.Number == round);
        return r is not null && !IsPastLockout(r, now) && WhyClosed(season, r) is null;
    }

    /// <summary>
    /// Why no team can be named for a round, even by an admin's override: an admin locked it, or its
    /// scores are in (naming a team clears them). Null when only the lockout time stands in the way.
    /// </summary>
    public static string? WhyClosed(Season season, Round round)
    {
        var name = round.Stage == Stage.Regular ? $"round {round.Number}" : round.Name;
        if (season.LockedRounds.Contains(round.Number))
        {
            return $"Teams for {name} can't change: the round is locked.";
        }

        return round.Matches.Any(m => m.HomeLineup.Concat(m.AwayLineup).Any(s => s.Points is not null))
            ? $"Teams for {name} can't change: its scores are in, and naming a team would clear them."
            : null;
    }

    /// <summary>
    /// The coach's last named team, with scores cleared and anyone no longer on their list left blank. Players
    /// with an AFL bye stay in it: they just don't play that round, and are back for the next.
    /// </summary>
    public static DefaultTeam DefaultLineup(Season season, int round, string coachId)
    {
        var eligible = EligiblePlayers(season, coachId, round).Select(p => ListRules.PlayerKey(p.Player, p.Club)).ToHashSet();
        var previous = season.Rounds.Where(r => r.Number < round).OrderByDescending(r => r.Number).FirstOrDefault(r => IsNamed(LineupOf(r, coachId)));
        var last = previous is null ? [] : LineupOf(previous, coachId)!;
        var slots = season.Settings.Slots.Select((pos, i) =>
            i < last.Count && eligible.Contains(ListRules.PlayerKey(last[i].Player, last[i].Club))
                ? new Slot(pos, last[i].Player, last[i].Club, null)
                : new Slot(pos, "", null, null));
        return new DefaultTeam([.. slots], previous?.Number);
    }

    /// <summary>The team that plays: the one named, else the carried-over default.</summary>
    public static IReadOnlyList<Slot> EffectiveLineup(Season season, Round round, string coachId) =>
        LineupOf(round, coachId) is { } named && IsNamed(named) ? named : DefaultLineup(season, round.Number, coachId).Slots;

    /// <summary>Fills every unnamed team in a round with its default. Returns who was carried over.</summary>
    public static (Season Season, IReadOnlyList<string> Coaches) CarryOver(Season season, int round)
    {
        var r = season.Rounds.FirstOrDefault(x => x.Number == round);
        if (r is null)
        {
            return (season, []);
        }

        var carried = new List<string>();
        var result = season;
        foreach (var coach in r.Matches.SelectMany(m => m.Coaches).Where(c => !IsNamed(LineupOf(r, c))))
        {
            var team = DefaultLineup(season, round, coach).Slots;
            if (IsNamed(team))
            {
                result = WithLineup(result, round, coach, team);
                carried.Add(coach);
            }
        }

        return (result, carried);
    }

    internal static Season WithLineup(Season season, int round, string coachId, IReadOnlyList<Slot> slots) =>
        season with
        {
            Rounds = [.. season.Rounds.Select(r => r.Number != round || SeatOf(r, coachId) is not { } seat
                ? r
                : r with
                {
                    Matches = [.. r.Matches.Select((m, i) => i != seat.Match ? m
                        : seat.Side == MatchSide.Home ? m with { HomeLineup = slots } : m with { AwayLineup = slots })],
                })],
        };
}

/// <summary>
/// Names a coach's team for a round. One pick per slot in the season's slot order; emergencies may be
/// left blank (null).
/// </summary>
/// <param name="Override">Admins may name a team after the round's lockout time (rulings), until the round is locked or scored.</param>
/// <param name="Was">The team as the caller saw it (empty: none named). If it has changed since, nothing is saved.</param>
public sealed record SubmitLineup(int Round, string CoachId, IReadOnlyList<PoolPlayer?> Picks, bool Override = false, IReadOnlyList<PoolPlayer?>? Was = null) : IClockedSeasonCommand
{
    CommandResult ISeasonCommand.Apply(Season season) =>
        throw new InvalidOperationException("A team is checked against the round's lockout: run it with the time it was sent.");

    /// <summary>Names the team as sent at <paramref name="now"/>: after the round's lockout only an admin's override gets in.</summary>
    public CommandResult Apply(Season season, DateTimeOffset now)
    {
        var round = season.Rounds.FirstOrDefault(r => r.Number == Round) ?? throw new CommandException("No such round.");
        var name = round.Stage == Stage.Regular ? $"round {Round}" : round.Name;
        if (LineupRules.SeatOf(round, CoachId) is not { } seat)
        {
            throw new CommandException($"{season.CoachName(CoachId)} has no game in {name}.");
        }

        if (!LineupRules.IsOpenForTeams(season, Round, now))
        {
            // An admin's override gets past the lockout time, never into a locked or scored round.
            if (!Override)
            {
                throw new CommandException($"Teams for {name} are locked.");
            }

            if (LineupRules.WhyClosed(season, round) is { } closed)
            {
                throw new CommandException(closed);
            }
        }

        var slots = season.Settings.Slots;
        if (Picks.Count != slots.Count)
        {
            throw new CommandException($"A team has {slots.Count} slots.");
        }

        var eligible = LineupRules.EligiblePlayers(season, CoachId, Round).Select(p => ListRules.PlayerKey(p.Player, p.Club)).ToHashSet();
        var seen = new HashSet<string>();
        var team = slots.Select((pos, i) =>
        {
            if (Picks[i] is not { Player.Length: > 0 } pick)
            {
                return pos.IsEmergency() ? new Slot(pos, "", null, null) : throw new CommandException("Pick a player for every starting position.");
            }

            var key = ListRules.PlayerKey(pick.Player, pick.Club);
            if (!eligible.Contains(key))
            {
                throw new CommandException($"{pick.Player} isn't on your list for {name}.");
            }

            if (AflByes.HasBye(season, round, pick.Club))
            {
                throw new CommandException($"{pick.Player} can't play in {name}: {AflImport.Clubs.GetValueOrDefault(pick.Club!, pick.Club!)} have a bye.");
            }

            return seen.Add(key) ? new Slot(pos, pick.Player, pick.Club, null) : throw new CommandException($"{pick.Player} is named twice.");
        }).ToList();

        var match = round.Matches[seat.Match];
        var named = Keys((seat.Side == MatchSide.Home ? match.HomeLineup : match.AwayLineup).Select(s => new PoolPlayer(s.Player, s.Club)));
        if (Was is not null && !named.SequenceEqual(Keys(Was)) && !named.SequenceEqual(Keys(Picks)))
        {
            throw new ChangedException($"{season.CoachName(CoachId)}'s team for {name} was changed while you had it open. Save again to use yours.");
        }

        return new(
            LineupRules.WithLineup(season, Round, CoachId, team),
            AuditAction.Lineup,
            $"{season.CoachName(CoachId)}: team named for {name}{(Override ? " (admin override)" : "")}");
    }

    /// <summary>A team as player keys in slot order, a blank slot as "". Empty when nobody is named.</summary>
    private static List<string> Keys(IEnumerable<PoolPlayer?> team)
    {
        var keys = team.Select(p => p is { Player.Length: > 0 } ? ListRules.PlayerKey(p.Player, p.Club) : "").ToList();
        return keys.TrueForAll(k => k.Length == 0) ? [] : keys;
    }
}
