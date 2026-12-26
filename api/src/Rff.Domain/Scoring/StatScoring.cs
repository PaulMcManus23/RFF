using Rff.Domain.Fixtures;

namespace Rff.Domain.Scoring;

/// <summary>Turns a player's stats into fantasy points with a season's <see cref="SeasonSettings.StatPoints"/>.</summary>
public static class StatScoring
{
    /// <summary>The points each stat was worth up to 2026.</summary>
    public static IReadOnlyDictionary<Position, IReadOnlyDictionary<Stat, int>> Standard { get; } =
        new Dictionary<Position, IReadOnlyDictionary<Stat, int>>
        {
            [Position.F] = new Dictionary<Stat, int> { [Stat.Goals] = 6, [Stat.Behinds] = 1 },
            [Position.M] = new Dictionary<Stat, int> { [Stat.Disposals] = 1 },
            [Position.T] = new Dictionary<Stat, int> { [Stat.Tackles] = 4 },
            [Position.R] = new Dictionary<Stat, int> { [Stat.Hitouts] = 1, [Stat.Marks] = 2 },
        };

    /// <summary>What each stat is worth in a slot (an emergency scores as its position; one for any position has none).</summary>
    public static IReadOnlyDictionary<Stat, int> For(SeasonSettings settings, SlotCode slot) =>
        (slot.Position() is { } position ? settings.StatPoints.GetValueOrDefault(position) : null) ?? new Dictionary<Stat, int>();

    /// <summary>The stats that score in a slot: the ones to ask for.</summary>
    public static IReadOnlyList<Stat> Counted(SeasonSettings settings, SlotCode slot) =>
        [.. For(settings, slot).Where(p => p.Value != 0).Select(p => p.Key).Order()];

    public static int Points(SeasonSettings settings, SlotCode slot, IReadOnlyDictionary<Stat, int> stats)
    {
        var worth = For(settings, slot);
        return stats.Sum(s => s.Value * worth.GetValueOrDefault(s.Key));
    }

    /// <summary>
    /// Whether a season's scoring is fixed: once it's under way, what each stat is worth and how
    /// scores are entered can't change, so every round is scored the same way.
    /// </summary>
    public static bool IsFixed(SeasonStatus status) => status.IsUnderWay();

    /// <summary>Same scoring: the same entry and the same worth for every stat (a stat left out is 0).</summary>
    public static bool SameScoring(SeasonSettings a, SeasonSettings b) =>
        a.ScoreEntry == b.ScoreEntry && SameWorth(a, b);

    /// <summary>Whether every stat is worth the same at every position. One left out is worth nothing.</summary>
    public static bool SameWorth(SeasonSettings a, SeasonSettings b) =>
        Enum.GetValues<Position>().All(p => Enum.GetValues<Stat>().All(st => Worth(a, p, st) == Worth(b, p, st)));

    private static int Worth(SeasonSettings settings, Position position, Stat stat) =>
        settings.StatPoints.GetValueOrDefault(position)?.GetValueOrDefault(stat) ?? 0;
}

/// <summary>How one score edit lands on a slot, by the season's <see cref="ScoreEntry"/> (strategy).</summary>
public interface IScoreEntry
{
    Slot Apply(Slot slot, Commands.ScoreEdit edit, SeasonSettings settings);
}

public static class ScoreEntries
{
    private static readonly Dictionary<ScoreEntry, IScoreEntry> Entries = new()
    {
        [ScoreEntry.Points] = new PointsEntry(),
        [ScoreEntry.Stats] = new StatsEntry(),
    };

    public static IScoreEntry For(ScoreEntry entry) => Entries[entry];
}

internal sealed class PointsEntry : IScoreEntry
{
    public Slot Apply(Slot slot, Commands.ScoreEdit edit, SeasonSettings settings) =>
        edit.Stats is not null
            ? throw new CommandException("This season takes points, not stats.")
            : edit.HasPoints ? slot with { Points = edit.Points } : slot;
}

internal sealed class StatsEntry : IScoreEntry
{
    public Slot Apply(Slot slot, Commands.ScoreEdit edit, SeasonSettings settings)
    {
        if (edit.HasPoints && edit.Points is not null)
        {
            throw new CommandException("This season takes stats: points are worked out from them.");
        }

        if (edit.Stats is null)
        {
            // A did-not-play ruling, or clearing the score.
            return edit.HasPoints ? slot with { Points = null, Stats = null } : slot;
        }

        if (edit.Stats.Values.Any(v => v < 0))
        {
            throw new CommandException($"{slot.Player}'s stats can't be negative.");
        }

        // No stats at all clears the score; zeros are a game with nothing that scores.
        return edit.Stats.Count == 0
            ? slot with { Points = null, Stats = null }
            : slot with { Stats = edit.Stats, Points = StatScoring.Points(settings, slot.Pos, edit.Stats) };
    }
}
