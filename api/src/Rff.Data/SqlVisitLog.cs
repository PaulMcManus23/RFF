using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Rff.Data.Rows;

namespace Rff.Data;

/// <summary>Keeps visits in Azure SQL: one row for each sign-in. The default collation ignores case, as emails do.</summary>
public sealed partial class SqlVisitLog(IDbContextFactory<RffDbContext> contexts, ILogger<SqlVisitLog> logger) : IVisitLog
{
    public async Task RecordAsync(string email, bool linked, DateTimeOffset at, CancellationToken cancellationToken)
    {
        try
        {
            if (SeasonRows.NormalEmail(email) is { } address)
            {
                await SaveAsync(address, linked, at, cancellationToken);
            }
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            RecordFailed(logger, e);
        }
    }

    public async Task<IReadOnlyList<Visitor>> ListAsync(CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await db.Visitors
            .Select(v => new Visitor(v.Email, v.LastSeen, v.Visits, db.People.Any(p => p.Email == v.Email)))
            .ToListAsync(cancellationToken);
    }

    private async Task SaveAsync(string email, bool linked, DateTimeOffset at, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var visitBefore = at - VisitRules.SameVisit;
        var known = await db.Visitors.Where(v => v.Email == email).ExecuteUpdateAsync(
            set => set
                .SetProperty(v => v.Visits, v => v.LastSeen <= visitBefore ? v.Visits + 1 : v.Visits)
                .SetProperty(v => v.LastSeen, at),
            cancellationToken);
        if (known > 0)
        {
            return;
        }

        if (!linked)
        {
            var oldest = at - VisitRules.KeepUnlinked;
            var strangers = db.Visitors.Where(v => !db.People.Any(p => p.Email == v.Email));
            await strangers.Where(v => v.LastSeen < oldest).ExecuteDeleteAsync(cancellationToken);
            if (await strangers.CountAsync(cancellationToken) >= VisitRules.MaxUnlinked)
            {
                return;
            }
        }

        db.Visitors.Add(new VisitorRow { Email = email, LastSeen = at, Visits = 1 });
        await db.SaveChangesAsync(cancellationToken);
    }

    // No email in the message: logs go to Application Insights.
    [LoggerMessage(Level = LogLevel.Warning, Message = "Couldn't note a visit.")]
    private static partial void RecordFailed(ILogger logger, Exception exception);
}
