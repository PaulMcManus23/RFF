using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Rff.Cosmos;
using Rff.Data;
using Rff.Domain.Serialization;

namespace Rff.Api;

public static class LeagueStorage
{
    /// <summary>
    /// Where the league is kept: Cosmos DB when it has a connection string (<c>ConnectionStrings:Cosmos</c>), else
    /// Azure SQL (<c>ConnectionStrings:Rff</c>). <c>League:InMemory</c> keeps it in memory instead, for running
    /// offline, starting from the season-*.json exports in <c>League:SeedFolder</c>.
    /// </summary>
    /// <exception cref="InvalidOperationException">
    /// None of them is set. Starting anyway would show an empty league and lose whatever was saved in it.
    /// </exception>
    public static IServiceCollection AddLeagueStorage(this IServiceCollection services, IConfiguration configuration)
    {
        if (configuration.GetConnectionString("Cosmos") is { Length: > 0 } cosmos)
        {
            return services.AddCosmosStores(cosmos);
        }

        if (configuration.GetConnectionString("Rff") is { Length: > 0 } sql)
        {
            return services.AddSqlSeasonStore(sql);
        }

        if (!configuration.GetValue<bool>("League:InMemory"))
        {
            throw new InvalidOperationException("Nowhere to keep the league: set ConnectionStrings:Cosmos or ConnectionStrings:Rff (or League:InMemory to try it offline).");
        }

        var folder = configuration["League:SeedFolder"];
        var seed = folder is not null && Directory.Exists(folder)
            ? Directory.GetFiles(folder, "season-*.json").Where(f => !f.EndsWith(".expected.json", StringComparison.Ordinal)).Select(f => SeasonJson.Read(File.ReadAllText(f)))
            : [];
        services.AddSingleton<ISeasonStore>(new InMemorySeasonStore(seed));
        services.AddSingleton<IVisitLog, InMemoryVisitLog>();
        services.AddSingleton<IPlannedPositions, InMemoryPlannedPositions>();
        services.AddSingleton<IJottings, InMemoryJottings>();
        services.AddSingleton<IPlayerStats, InMemoryPlayerStats>();
        return services;
    }
}
