using Rff.Domain.Draft;

namespace Rff.Application;

/// <summary>Coaches' wish lists and notes for the draft. Only ever read for the coach whose they are.</summary>
public interface IJottings
{
    /// <summary>One coach's jottings for a season, in wish list order.</summary>
    Task<IReadOnlyList<Jotting>> ListAsync(int year, string coachId, CancellationToken cancellationToken);

    /// <summary>Changes a coach's jottings: all of the changes, or none.</summary>
    Task SaveAsync(int year, string coachId, IReadOnlyList<JottingChange> changes, CancellationToken cancellationToken);
}

/// <summary>Keeps jottings in memory: for tests, and for running the API without a database.</summary>
public sealed class InMemoryJottings : IJottings
{
    private readonly Lock gate = new();
    private readonly Dictionary<(int Year, string CoachId), Dictionary<(string Player, string? Club), Jotting>> all = [];

    public Task<IReadOnlyList<Jotting>> ListAsync(int year, string coachId, CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult<IReadOnlyList<Jotting>>(
                [.. (all.GetValueOrDefault((year, coachId)) ?? []).Values.OrderBy(j => j.Rank)]);
        }
    }

    public Task SaveAsync(int year, string coachId, IReadOnlyList<JottingChange> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        lock (gate)
        {
            if (!all.TryGetValue((year, coachId), out var mine))
            {
                all[(year, coachId)] = mine = [];
            }

            foreach (var change in changes)
            {
                var key = (change.Player, change.Club);
                if (JottingRules.Apply(mine.GetValueOrDefault(key), change) is { } after)
                {
                    mine[key] = after;
                }
                else
                {
                    mine.Remove(key);
                }
            }
        }

        return Task.CompletedTask;
    }
}
