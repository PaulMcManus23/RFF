using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;
using Rff.Domain.Draft;

namespace Rff.Data;

/// <summary>Keeps coaches' planned positions in Azure SQL: one row for each player with one.</summary>
public sealed class SqlPlannedPositions(IDbContextFactory<RffDbContext> contexts) : IPlannedPositions
{
    public async Task<IReadOnlyList<PlannedPosition>> ListAsync(int year, string coachId, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var rows = await db.PlannedPositions.AsNoTracking()
            .Where(n => n.Year == year && n.CoachId == coachId)
            .OrderBy(n => n.Id)
            .ToListAsync(cancellationToken);
        return [.. rows.Select(n => new PlannedPosition(n.Player, n.Club.Length == 0 ? null : n.Club, Enum.Parse<SlotCode>(n.Position)))];
    }

    public async Task SaveAsync(int year, string coachId, PlannedPosition plan, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(plan);
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        // No club is stored as '', so the unique index covers it.
        var club = plan.Club ?? "";
        var existing = db.PlannedPositions.Where(n => n.Year == year && n.CoachId == coachId && n.Player == plan.Player && n.Club == club);
        if (plan.Position?.ToString() is not { } position)
        {
            await existing.ExecuteDeleteAsync(cancellationToken);
            return;
        }

        if (await UpdateAsync() > 0)
        {
            return;
        }

        db.PlannedPositions.Add(new PlannedPositionRow { Year = year, CoachId = coachId, Player = plan.Player, Club = club, Position = position });
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // The same coach's other device may have added it in between. If not, it's a real failure.
            if (await UpdateAsync() == 0)
            {
                throw;
            }
        }

        Task<int> UpdateAsync() => existing.ExecuteUpdateAsync(
            set => set.SetProperty(n => n.Position, position), cancellationToken);
    }
}
