using Microsoft.Azure.Cosmos;
using Rff.Domain.Draft;

namespace Rff.Cosmos;

/// <summary>Keeps coaches' draft jottings in Cosmos DB: an item for each coach in each season.</summary>
public sealed class CosmosJottings(Container league) : IJottings
{
    public async Task<IReadOnlyList<Jotting>> ListAsync(int year, string coachId, CancellationToken cancellationToken) =>
        await league.FindAsync<JottingsItem>(JottingsItem.IdOf(year, coachId), Pk.Jottings, cancellationToken) is { } found
            ? [.. found.Item.Jottings.OrderBy(j => j.Rank)]
            : [];

    public async Task SaveAsync(int year, string coachId, IReadOnlyList<JottingChange> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        var id = JottingsItem.IdOf(year, coachId);

        // Only what each change names is replaced, so the coach's other device keeps its changes.
        await league.ChangeAsync<JottingsItem>(id, Pk.Jottings, before => new(id, Pk.Jottings, year, coachId, With(before?.Jottings ?? [], changes)), cancellationToken);
    }

    private static List<Jotting> With(IReadOnlyList<Jotting> before, IReadOnlyList<JottingChange> changes)
    {
        var all = before.ToList();
        foreach (var change in changes)
        {
            var at = all.FindIndex(j => j.Player == change.Player && j.Club == change.Club);
            var after = JottingRules.Apply(at < 0 ? null : all[at], change);
            if (at < 0)
            {
                if (after is not null)
                {
                    all.Add(after);
                }
            }
            else if (after is null)
            {
                all.RemoveAt(at);
            }
            else
            {
                all[at] = after;
            }
        }

        return all;
    }
}
