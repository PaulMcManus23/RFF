using System.Globalization;

namespace Rff.Domain.Lists;

/// <summary>
/// List rules: draft picks plus a limited number of in-season changes. A change delists one of the
/// coach's players (they're out for the season) and adds a player nobody else holds.
/// </summary>
public static class ListRules
{
    public static string PlayerKey(string player, string? club) => $"{player}|{club}";

    /// <summary>Every player on any coach's list, delisted ones included: none of them can be picked up.</summary>
    public static IReadOnlyDictionary<string, (string CoachId, ListEntry Entry)> TakenPlayers(Season season)
    {
        var taken = new Dictionary<string, (string, ListEntry)>();
        foreach (var (coachId, list) in season.Lists)
        {
            foreach (var entry in list)
            {
                taken[PlayerKey(entry.Player, entry.Club)] = (coachId, entry);
            }
        }

        return taken;
    }

    /// <summary>Players in this season's AFL pool who are on no list and have not been delisted.</summary>
    public static IReadOnlyList<PoolPlayer> AvailablePlayers(Season season)
    {
        var taken = TakenPlayers(season);
        return [.. season.Players.Where(p => !taken.ContainsKey(PlayerKey(p.Player, p.Club)))];
    }

    public static int ChangesUsed(IEnumerable<ListEntry> list) => list.Count(e => e.Change);

    public static IReadOnlyList<ListEntry> ListOf(Season season, string coachId) =>
        season.Lists.TryGetValue(coachId, out var list) ? list : [];

    public static int ChangesLeft(Season season, string coachId) =>
        Math.Max(0, season.Settings.ChangesAllowed - ChangesUsed(ListOf(season, coachId)));

    /// <summary>First regular-season round with no scores yet; changes count from there.</summary>
    public static int NextRound(Season season) =>
        season.RegularRounds
            .Where(r => r.Matches.Any(m => m.HomeLineup.Concat(m.AwayLineup).Any(s => s.Points is not null)))
            .Select(r => r.Number)
            .DefaultIfEmpty(0)
            .Max() + 1;

    public static ListSummary Summary(Season season, string coachId)
    {
        var entries = ListOf(season, coachId);
        var used = ChangesUsed(entries);
        var allowed = season.Settings.ChangesAllowed;
        return new ListSummary(entries, entries.Count(e => e.Delisted != true), [.. entries.Where(e => e.Change)], used, allowed, Math.Max(0, allowed - used));
    }
}

public sealed record ListSummary(IReadOnlyList<ListEntry> Entries, int Active, IReadOnlyList<ListEntry> Changes, int Used, int Allowed, int Left);

public class ListChangeException(string message) : CommandException(message);

/// <summary>Delists <paramref name="OutPick"/> and adds <paramref name="Incoming"/> as the next D pick.</summary>
/// <param name="Override">Admins may go past the season's change limit (rulings).</param>
public sealed record ChangeList(string CoachId, string OutPick, PoolPlayer Incoming, int FromRound, bool Override = false) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        if (!season.Lists.TryGetValue(CoachId, out var list))
        {
            throw new ListChangeException("That coach has no list this season.");
        }

        var outgoing = list.FirstOrDefault(p => p.Pick == OutPick) ?? throw new ListChangeException("That player is not on the list.");
        if (outgoing.Delisted == true)
        {
            throw new ListChangeException($"{outgoing.Player} is already delisted.");
        }

        if (FromRound < 1 || (season.Rounds.Count > 0 && !season.Rounds.Any(r => r.Number == FromRound)))
        {
            throw new ListChangeException($"{season.Year} has no round {FromRound}.");
        }

        if (!Override && ListRules.ChangesLeft(season, CoachId) == 0)
        {
            throw new ListChangeException($"All {season.Settings.ChangesAllowed} changes have been used.");
        }

        var key = ListRules.PlayerKey(Incoming.Player, Incoming.Club);
        if (!season.Players.Any(p => ListRules.PlayerKey(p.Player, p.Club) == key))
        {
            throw new ListChangeException($"{Incoming.Player} is not in this season's AFL lists.");
        }

        if (ListRules.TakenPlayers(season).ContainsKey(key))
        {
            throw new ListChangeException($"{Incoming.Player} is already taken or delisted.");
        }

        var label = string.Create(CultureInfo.InvariantCulture, $"D{ListRules.ChangesUsed(list) + 1}");
        var added = new ListEntry(label, Incoming.Player, Incoming.Club, Change: true) { Replaces = outgoing.Player, FromRound = FromRound };
        var lists = new Dictionary<string, IReadOnlyList<ListEntry>>(season.Lists)
        {
            [CoachId] = [.. list.Select(p => p == outgoing ? p with { Delisted = true } : p), added],
        };
        return new(
            season with { Lists = lists },
            AuditAction.ListChange,
            $"{season.CoachName(CoachId)}: {outgoing.Player} delisted, {added.Player} in as {label} from round {FromRound}{(Override ? " (admin override)" : "")}");
    }
}
