using System.Globalization;
using Rff.Domain.Lists;

namespace Rff.Domain.Draft;

/// <summary>One place in the draft: the overall pick number, its round and the coach who makes it.</summary>
public sealed record DraftSlot(int Overall, int Round, string CoachId);

public sealed record DraftPick(int Overall, int Round, string CoachId, string Player, string? Club);

/// <param name="Order">Coaches in first-round order.</param>
/// <param name="Next">The pick on the clock, or null once the draft is done.</param>
public sealed record DraftState(IReadOnlyList<Coach> Order, int Rounds, int Total, IReadOnlyList<DraftPick> Picks, DraftSlot? Next);

/// <summary>
/// The draft: a snake draft over the season's AFL pool. Picks are the numbered entries on each
/// coach's list ("1" is their first-round pick), so the board, whose turn it is and what's left all
/// come from the lists. The web app runs the same rules (draft.ts).
/// </summary>
public static class DraftRules
{
    public static bool IsDraftPick(ListEntry entry) => !entry.Change && entry.Pick.Length > 0 && entry.Pick.All(char.IsAsciiDigit);

    public static IReadOnlyList<Coach> Order(Season season) => [.. season.Coaches.OrderBy(c => c.DraftPosition)];

    /// <summary>Snake order: round 1 runs first to last, round 2 last to first, and so on.</summary>
    public static DraftSlot Slot(Season season, int overall)
    {
        var order = Order(season);
        var n = order.Count;
        var round = ((overall - 1) / n) + 1;
        var inRound = overall - ((round - 1) * n);
        var index = round % 2 == 1 ? inRound - 1 : n - inRound;
        return new DraftSlot(overall, round, order[index].Id);
    }

    /// <summary>The overall pick number a coach's pick in a round was.</summary>
    public static int Overall(Season season, string coachId, int round)
    {
        var order = Order(season);
        var n = order.Count;
        var position = order.ToList().FindIndex(c => c.Id == coachId) + 1;
        return ((round - 1) * n) + (round % 2 == 1 ? position : n - position + 1);
    }

    public static DraftState State(Season season)
    {
        var order = Order(season);
        var rounds = season.Settings.DraftRounds;
        var total = rounds * order.Count;
        var picks = order
            .SelectMany(c => ListRules.ListOf(season, c.Id).Where(IsDraftPick).Select(e =>
            {
                var round = int.Parse(e.Pick, CultureInfo.InvariantCulture);
                return new DraftPick(Overall(season, c.Id, round), round, c.Id, e.Player, e.Club);
            }))
            .OrderBy(p => p.Overall)
            .ToList();
        var next = season.Status == SeasonStatus.Drafting && picks.Count < total ? Slot(season, picks.Count + 1) : null;
        return new DraftState(order, rounds, total, picks, next);
    }

    /// <summary>Whether the season has started being played: lineups named or list changes made.</summary>
    public static bool PlayStarted(Season season) =>
        season.Lists.Values.Any(l => l.Any(e => e.Change)) ||
        season.Rounds.Any(r => r.Matches.Any(m => m.HomeLineup.Count > 0 || m.AwayLineup.Count > 0));
}

/// <summary>Admin: opens the draft. Coaches and the draft order are fixed from here on.</summary>
public sealed record OpenDraft : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        if (season.Status != SeasonStatus.Setup)
        {
            throw new CommandException("The draft can only open while the season is being set up.");
        }

        if (season.Coaches.Count < 2)
        {
            throw new CommandException("A draft needs at least two coaches.");
        }

        if (season.Players.Count == 0)
        {
            throw new CommandException("Import the AFL lists before the draft.");
        }

        if (season.Lists.Values.Any(l => l.Count > 0))
        {
            throw new CommandException("Lists already have players. Clear them before the draft.");
        }

        var opened = season with { Status = SeasonStatus.Drafting };
        var first = DraftRules.Slot(opened, 1);
        return new(opened, AuditAction.Draft, $"{season.Year} draft opened. {season.CoachName(first.CoachId)} picks first.");
    }
}

/// <summary>The coach on the clock takes a player. The last pick ends the draft and starts the season.</summary>
/// <param name="Overall">
/// Which pick it's for. A coach can have two in a row, so without it a pick made twice at once would
/// take their next one too.
/// </param>
public sealed record MakePick(string CoachId, PoolPlayer Player, int? Overall = null) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var state = DraftRules.State(season);
        if (season.Status != SeasonStatus.Drafting || state.Next is not { } next)
        {
            throw new CommandException("The draft isn't open.");
        }

        if (next.CoachId != CoachId)
        {
            throw new CommandException($"It's {season.CoachName(next.CoachId)}'s pick.");
        }

        if (Overall is { } overall && overall != next.Overall)
        {
            throw new ChangedException(string.Create(CultureInfo.InvariantCulture, $"Someone else changed the draft: it's up to pick {next.Overall}, not {overall}. Check it, then pick again."));
        }

        var key = ListRules.PlayerKey(Player.Player, Player.Club);
        var pooled = season.Players.FirstOrDefault(p => ListRules.PlayerKey(p.Player, p.Club) == key)
            ?? throw new CommandException($"{Player.Player} isn't in this season's AFL lists.");
        if (ListRules.TakenPlayers(season).TryGetValue(key, out var taken))
        {
            throw new CommandException($"{Player.Player} is already on {season.CoachName(taken.CoachId)}'s list.");
        }

        var entry = new ListEntry(next.Round.ToString(CultureInfo.InvariantCulture), pooled.Player, pooled.Club, Change: false);
        var done = next.Overall == state.Total;
        var lists = new Dictionary<string, IReadOnlyList<ListEntry>>(season.Lists)
        {
            [CoachId] = [.. ListRules.ListOf(season, CoachId), entry],
        };
        return new(
            season with { Status = done ? SeasonStatus.InSeason : SeasonStatus.Drafting, Lists = lists },
            AuditAction.Draft,
            $"Pick {next.Overall} (round {next.Round}): {season.CoachName(CoachId)} took {pooled.Player} ({pooled.Club}){(done ? ". The draft is complete." : "")}");
    }
}

/// <summary>Admin: takes back the last pick (a misclick, or the wrong player). Reopens a just-finished draft.</summary>
/// <param name="Overall">The pick being taken back. If it isn't the last one any more, nothing is undone.</param>
/// <param name="Player">Who was taken with it.</param>
public sealed record UndoPick(int? Overall = null, string? Player = null) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var justFinished = season.Status == SeasonStatus.InSeason && !DraftRules.PlayStarted(season);
        if (season.Status != SeasonStatus.Drafting && !justFinished)
        {
            throw new CommandException("The draft isn't open.");
        }

        var picks = DraftRules.State(season with { Status = SeasonStatus.Drafting }).Picks;
        if (Overall is { } overall && (picks.Count == 0 || picks[^1].Overall != overall || (Player is not null && picks[^1].Player != Player)))
        {
            throw new ChangedException(string.Create(CultureInfo.InvariantCulture, $"Pick {overall} isn't the last pick any more: someone else changed the draft. Check it, then try again."));
        }

        var last = picks.Count > 0 ? picks[^1] : throw new CommandException("No picks have been made yet.");
        var round = last.Round.ToString(CultureInfo.InvariantCulture);
        var lists = new Dictionary<string, IReadOnlyList<ListEntry>>(season.Lists)
        {
            [last.CoachId] = [.. season.Lists[last.CoachId].Where(e => !(DraftRules.IsDraftPick(e) && e.Pick == round))],
        };
        return new(
            season with { Status = SeasonStatus.Drafting, Lists = lists },
            AuditAction.Draft,
            $"Pick {last.Overall} undone: {last.Player} is back in the pool");
    }
}

/// <summary>
/// Admin: starts the draft again. Clears every list (draft picks and any in-season changes) and
/// every named team, since they were picked from those lists, and puts the season back to setup.
/// The coaches, draft order, AFL lists and fixture stay. Refused once a round has a score.
/// </summary>
public sealed record ResetDraft : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var scored = season.Rounds.OrderBy(r => r.Number).FirstOrDefault(r => r.Matches.Any(m => m.HomeLineup.Concat(m.AwayLineup).Any(s => s.Points is not null)));
        if (scored is not null)
        {
            var name = scored.Stage == Stage.Regular ? $"Round {scored.Number.ToString(CultureInfo.InvariantCulture)}" : scored.Name;
            throw new CommandException($"{name} has scores: the draft can't be reset once the season is being played.");
        }

        var entries = season.Lists.Values.SelectMany(l => l).ToList();
        var picks = entries.Count(DraftRules.IsDraftPick);
        // An open draft with no picks (every one undone) can still go back to setting up.
        if (picks == 0 && season.Status != SeasonStatus.Drafting)
        {
            throw new CommandException("There are no draft picks to clear.");
        }

        var changes = entries.Count - picks;
        var teams = season.Rounds.Sum(r => r.Matches.Sum(m => (Named(m.HomeLineup) ? 1 : 0) + (Named(m.AwayLineup) ? 1 : 0)));
        var rounds = teams == 0 ? season.Rounds : [.. season.Rounds.Select(r =>
            r.Matches.Any(m => Named(m.HomeLineup) || Named(m.AwayLineup))
                ? r with { Matches = [.. r.Matches.Select(m => m with { HomeLineup = Cleared(m.HomeLineup), AwayLineup = Cleared(m.AwayLineup) })] }
                : r)];
        var lists = season.Lists.ToDictionary(l => l.Key, IReadOnlyList<ListEntry> (_) => []);

        string[] extras = [.. new[] { Count(changes, "list change"), Count(teams, "named team") }.Where(s => s.Length > 0)];
        var also = extras.Length > 0 ? ", " + string.Join(" and ", extras) : "";
        return new(
            season with { Status = SeasonStatus.Setup, Lists = lists, Rounds = rounds },
            AuditAction.Draft,
            picks == 0 ? "Draft reset: no picks made, back to setting up" : $"Draft reset: {Count(picks, "pick")}{also} cleared, back to setting up");
    }

    private static bool Named(IReadOnlyList<Slot> slots) => slots.Any(s => s.Player.Length > 0);

    private static IReadOnlyList<Slot> Cleared(IReadOnlyList<Slot> slots) => Named(slots) ? [] : slots;

    private static string Count(int n, string noun) =>
        n == 0 ? "" : $"{n.ToString(CultureInfo.InvariantCulture)} {noun}{(n == 1 ? "" : "s")}";
}
