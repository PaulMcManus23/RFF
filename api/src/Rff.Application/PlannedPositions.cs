using Rff.Domain.Commands;
using Rff.Domain.Draft;

namespace Rff.Application;

/// <summary>Where coaches plan to play their players. Only ever read for the coach whose plan it is.</summary>
public interface IPlannedPositions
{
    /// <summary>One coach's planned positions for a season.</summary>
    Task<IReadOnlyList<PlannedPosition>> ListAsync(int year, string coachId, CancellationToken cancellationToken);

    /// <summary>Sets the coach's planned position for a player, or clears it when it's null.</summary>
    Task SaveAsync(int year, string coachId, PlannedPosition plan, CancellationToken cancellationToken);
}

/// <summary>Keeps planned positions in memory: for tests, and for running the API without a database.</summary>
public sealed class InMemoryPlannedPositions : IPlannedPositions
{
    private readonly Lock gate = new();
    private readonly Dictionary<(int Year, string CoachId), List<PlannedPosition>> plans = [];

    public Task<IReadOnlyList<PlannedPosition>> ListAsync(int year, string coachId, CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult<IReadOnlyList<PlannedPosition>>([.. plans.GetValueOrDefault((year, coachId)) ?? []]);
        }
    }

    public Task SaveAsync(int year, string coachId, PlannedPosition plan, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(plan);
        lock (gate)
        {
            if (!plans.TryGetValue((year, coachId), out var mine))
            {
                plans[(year, coachId)] = mine = [];
            }

            var index = mine.FindIndex(n => n.Player == plan.Player && n.Club == plan.Club);
            if (plan.Position is null)
            {
                if (index >= 0)
                {
                    mine.RemoveAt(index);
                }
            }
            else if (index >= 0)
            {
                mine[index] = plan;
            }
            else
            {
                mine.Add(plan);
            }
        }

        return Task.CompletedTask;
    }
}

/// <summary>
/// For a store that doesn't keep planned positions: the wish list has them now. Only an app left open
/// since before it did still asks, and it's told, so nothing is lost without a word.
/// </summary>
public sealed class NoPlannedPositions : IPlannedPositions
{
    public Task<IReadOnlyList<PlannedPosition>> ListAsync(int year, string coachId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PlannedPosition>>([]);

    public Task SaveAsync(int year, string coachId, PlannedPosition plan, CancellationToken cancellationToken) =>
        throw new CommandException("Positions are in your wish list now. Refresh RFF to see them.");
}
