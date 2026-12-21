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

    /// <summary>What each stat is worth in a slot (an emergency scores as its position).</summary>
    public static IReadOnlyDictionary<Stat, int> For(SeasonSettings settings, SlotCode slot) =>
        settings.StatPoints.GetValueOrDefault(slot.Position()) ?? new Dictionary<Stat, int>();

    /// <summary>The stats that score in a slot: the ones to ask for.</summary>
    public static IReadOnlyList<Stat> Counted(SeasonSettings settings, SlotCode slot) =>
        [.. For(settings, slot).Where(p => p.Value != 0).Select(p => p.Key).Order()];

    public static int Points(SeasonSettings settings, SlotCode slot, IReadOnlyDictionary<Stat, int> stats)
    {
        var worth = For(settings, slot);
        return stats.Sum(s => s.Value * worth.GetValueOrDefault(s.Key));
    }

    /// <summary>
    /// Works out every stat-entered score again (after the points per stat change). Rounds with
    /// nothing to change stay the same objects, so the store only rewrites what changed.
    /// </summary>
    public static (Season Season, int Changed) Rescore(Season season, SeasonSettings settings)
    {
        var changed = 0;
        IReadOnlyList<Slot> Lineup(IReadOnlyList<Slot> slots)
        {
            var next = slots.Select(s =>
            {
                if (s.Stats is null)
                {
                    return s;
                }

                var points = Points(settings, s.Pos, s.Stats);
                if (points == s.Points)
                {
                    return s;
                }

                changed++;
                return s with { Points = points };
            }).ToList();
            return next.SequenceEqual(slots, ReferenceEqualityComparer.Instance) ? slots : next;
        }

        var rounds = season.Rounds.Select(r =>
        {
            var matches = r.Matches.Select(m =>
            {
                var home = Lineup(m.HomeLineup);
                var away = Lineup(m.AwayLineup);
                return home == m.HomeLineup && away == m.AwayLineup ? m : m with { HomeLineup = home, AwayLineup = away };
            }).ToList();
            return matches.SequenceEqual(r.Matches, ReferenceEqualityComparer.Instance) ? r : r with { Matches = matches };
        }).ToList();
        return changed == 0 ? (season, 0) : (season with { Rounds = rounds }, changed);
    }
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
