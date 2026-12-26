using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Rff.Data;

public static class DataServices
{
    /// <summary>
    /// Stores seasons, visits, planned positions, draft jottings and player stats in SQL. Retries on transient faults, which include the free tier's
    /// "database is resuming" error after it auto-pauses.
    /// </summary>
    public static IServiceCollection AddSqlSeasonStore(this IServiceCollection services, string connectionString)
    {
        services.AddDbContextFactory<RffDbContext>(options => Configure(options, connectionString));
        services.AddSingleton<ISeasonStore, SqlSeasonStore>();
        services.AddSingleton<IVisitLog, SqlVisitLog>();
        services.AddSingleton<IPlannedPositions, SqlPlannedPositions>();
        services.AddSingleton<IJottings, SqlJottings>();
        services.AddSingleton<IPlayerStats, SqlPlayerStats>();
        return services;
    }

    public static DbContextOptionsBuilder Configure(DbContextOptionsBuilder options, string connectionString)
    {
        ArgumentNullException.ThrowIfNull(options);
        return options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(
            maxRetryCount: 6,
            maxRetryDelay: TimeSpan.FromSeconds(30),
            errorNumbersToAdd: [40613]));
    }
}
