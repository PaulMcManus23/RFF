using Rff.Domain.Lists;
using Rff.Domain.Scoring;

namespace Rff.Domain.Commands;

/// <summary>Puts one admin's changed settings onto the season's settings as they are now.</summary>
internal static class SettingsMerge
{
    /// <exception cref="ChangedException">Someone else changed one of the same settings.</exception>
    public static SaveSettings Onto(Season season, SaveSettings mine, SettingsSeen was)
    {
        var clashes = new List<string>();
        var (now, sent, seen) = (season.Settings, mine.Settings, was.Settings);

        T Pick<T>(string name, T before, T wanted, T current, Func<T, T, bool> same)
        {
            if (same(wanted, before))
            {
                return current;
            }

            if (!same(current, before) && !same(current, wanted))
            {
                clashes.Add(name);
            }

            return wanted;
        }

        T Value<T>(string name, Func<SeasonSettings, T> of) => Pick(name, of(seen), of(sent), of(now), EqualityComparer<T>.Default.Equals);
        IReadOnlyList<T> Items<T>(string name, Func<SeasonSettings, IReadOnlyList<T>> of) => Pick(name, of(seen), of(sent), of(now), (a, b) => a.SequenceEqual(b));

        var settings = new SeasonSettings(
            Value("entry fee", s => s.EntryFee),
            Value("score of the week amount", s => s.SowAmount),
            Items("prize split", s => s.PrizeSplit),
            Value("points for a win", s => s.PointsWin),
            Value("points for a draw", s => s.PointsDraw),
            Value("points for a bye", s => s.PointsBye),
            Value("finals format", s => s.FinalsFormat),
            Value("drawn final rule", s => s.DrawnFinal),
            Value("draft rounds", s => s.DraftRounds),
            Value("team scoring", s => s.TeamScoring),
            Value("list changes allowed", s => s.ChangesAllowed),
            Items("team positions", s => s.Slots))
        {
            ScoreEntry = Value("score entry", s => s.ScoreEntry),
            StatPoints = Pick("points for each stat", seen, sent, now, StatScoring.SameWorth).StatPoints,
        };
        var status = Pick("season status", was.Status, mine.Status, season.Status, (a, b) => a == b);
        return clashes.Count == 0
            ? new SaveSettings(settings, status)
            : throw new ChangedException($"Someone else changed this while you had it open: {string.Join(", ", clashes)}. Save again to use yours.");
    }
}

/// <summary>Puts score edits onto a round as it is now: on the right player, without undoing anyone else's.</summary>
internal static class ScoreMerge
{
    /// <exception cref="ChangedException">A player has left the team, or someone else changed the same score.</exception>
    public static IReadOnlyList<ScoreEdit> Onto(Round round, IReadOnlyList<ScoreEdit> edits)
    {
        var clashes = new List<string>();
        IReadOnlyList<ScoreEdit> placed = [.. edits.Select(e => Place(round, e, clashes))];
        return clashes.Count == 0
            ? placed
            : throw new ChangedException($"Someone else changed this while you had it open: {string.Join(", ", clashes)}. Save again to use yours.");
    }

    private static ScoreEdit Place(Round round, ScoreEdit edit, List<string> clashes)
    {
        if (edit.Player is not { Length: > 0 } player)
        {
            return edit;
        }

        var match = round.Matches.ElementAtOrDefault(edit.Match);
        IReadOnlyList<Slot> lineup = match is null ? [] : edit.Side == MatchSide.Home ? match.HomeLineup : match.AwayLineup;
        var key = ListRules.PlayerKey(player, edit.Club);
        bool Is(Slot? slot) => slot is not null && ListRules.PlayerKey(slot.Player, slot.Club) == key;

        var at = Is(lineup.ElementAtOrDefault(edit.Slot)) ? edit.Slot : lineup.ToList().FindIndex(Is);
        if (at < 0)
        {
            throw new ChangedException($"{player} isn't in that team any more. Check the team, then enter the scores again.");
        }

        var slot = lineup[at];
        var settled = edit with { Slot = at };
        if (edit.Was is not { } was)
        {
            return settled;
        }

        if (edit.Stats is null)
        {
            if (edit.HasPoints && slot.Points != was.Points && slot.Points != edit.Points)
            {
                clashes.Add(Now(slot));
            }

            return settled;
        }

        // Stat by stat: one person can enter a player's goals while another enters their tackles.
        var stats = new Dictionary<Stat, int>();
        var clashed = false;
        foreach (var stat in Enum.GetValues<Stat>())
        {
            var (before, wanted, current) = (Of(was.Stats, stat), Of(edit.Stats, stat), Of(slot.Stats, stat));
            clashed |= wanted != before && current != before && current != wanted;
            if ((wanted == before ? current : wanted) is { } value)
            {
                stats[stat] = value;
            }
        }

        if (clashed)
        {
            clashes.Add(Now(slot));
        }

        return settled with { Stats = stats };
    }

    private static int? Of(IReadOnlyDictionary<Stat, int>? stats, Stat stat) =>
        stats is not null && stats.TryGetValue(stat, out var value) ? value : null;

    private static string Now(Slot slot) => slot.Points is { } points
        ? string.Create(System.Globalization.CultureInfo.InvariantCulture, $"{slot.Player} (now {points})")
        : $"{slot.Player} (now blank)";
}
