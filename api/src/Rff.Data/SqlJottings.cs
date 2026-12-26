using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;
using Rff.Domain.Draft;

namespace Rff.Data;

/// <summary>Keeps coaches' draft jottings in Azure SQL: a row for each player with one.</summary>
public sealed class SqlJottings(IDbContextFactory<RffDbContext> contexts) : IJottings
{
    public async Task<IReadOnlyList<Jotting>> ListAsync(int year, string coachId, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var rows = await db.Jottings.AsNoTracking()
            .Where(j => j.Year == year && j.CoachId == coachId)
            .OrderBy(j => j.Rank).ThenBy(j => j.Id)
            .ToListAsync(cancellationToken);
        return [.. rows.Select(Read)];
    }

    public async Task SaveAsync(int year, string coachId, IReadOnlyList<JottingChange> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        try
        {
            await TryAsync();
        }
        catch (DbUpdateException)
        {
            // The coach's other device may have added or removed the same player in between. If not, it fails again.
            await TryAsync();
        }

        async Task TryAsync()
        {
            await using var db = await contexts.CreateDbContextAsync(cancellationToken);
            var rows = await db.Jottings
                .Where(j => j.Year == year && j.CoachId == coachId)
                .ToDictionaryAsync(j => (j.Player, j.Club), cancellationToken);
            foreach (var change in changes)
            {
                // No club is stored as '', so the unique index covers it.
                var key = (change.Player, Club: change.Club ?? "");
                var row = rows.GetValueOrDefault(key);
                if (JottingRules.Apply(row is null ? null : Read(row), change) is not { } after)
                {
                    if (row is not null)
                    {
                        db.Jottings.Remove(row);
                        rows.Remove(key);
                    }

                    continue;
                }

                if (row is null)
                {
                    rows[key] = row = new JottingRow { Year = year, CoachId = coachId, Player = key.Player, Club = key.Club };
                    db.Jottings.Add(row);
                }

                Write(row, after);
            }

            await db.SaveChangesAsync(cancellationToken);
        }
    }

    internal static JottingRow Row(int year, string coachId, Jotting jotting)
    {
        var row = new JottingRow { Year = year, CoachId = coachId, Player = jotting.Player, Club = jotting.Club ?? "" };
        Write(row, jotting);
        return row;
    }

    // Only columns that differ are written, so another device's change to the rest stays.
    private static void Write(JottingRow row, Jotting jotting)
    {
        row.Note = jotting.Note;
        row.Positions = string.Join(',', jotting.Positions);
        row.Smokie = jotting.Smokie;
        row.Wished = jotting.Wished;
        row.Rank = jotting.Rank;
    }

    internal static Jotting Read(JottingRow row) => new(
        row.Player,
        row.Club.Length == 0 ? null : row.Club,
        row.Note,
        [.. row.Positions.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(Enum.Parse<SlotCode>)],
        row.Smokie,
        row.Wished,
        row.Rank);
}
