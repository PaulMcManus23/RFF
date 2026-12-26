using Microsoft.Azure.Cosmos;
using Microsoft.Extensions.DependencyInjection;
using Rff.Domain.Serialization;

namespace Rff.Cosmos;

public static class CosmosServices
{
    public const string Database = "rff";

    public const string Container = "league";

    public static IServiceCollection AddCosmosStores(this IServiceCollection services, string connectionString)
    {
        services.AddSingleton(_ => Client(connectionString));
        services.AddSingleton(s => s.GetRequiredService<CosmosClient>().GetContainer(Database, Container));
        services.AddSingleton<ISeasonStore, CosmosSeasonStore>();
        services.AddSingleton<IVisitLog, CosmosVisitLog>();
        services.AddSingleton<IJottings, CosmosJottings>();
        services.AddSingleton<IPlayerStats, CosmosPlayerStats>();
        services.AddSingleton<IPlannedPositions, NoPlannedPositions>();
        return services;
    }

    /// <summary>A client that reads and writes the same JSON as the API. Gateway mode needs only HTTPS out, and is all the emulator has.</summary>
    public static CosmosClient Client(string connectionString) => new(connectionString, new CosmosClientOptions
    {
        ApplicationName = "rff",
        ConnectionMode = ConnectionMode.Gateway,
        UseSystemTextJsonSerializerWithOptions = SeasonJson.Options,
    });

    /// <summary>Makes the database and container if they aren't there: for the emulator. In Azure, main.bicep does.</summary>
    public static async Task<Container> CreateAsync(this CosmosClient client, string database, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(client);
        var made = await client.CreateDatabaseIfNotExistsAsync(database, cancellationToken: cancellationToken);
        return await made.Database.CreateContainerIfNotExistsAsync(Properties(), cancellationToken: cancellationToken);
    }

    /// <summary>Only what queries filter on is indexed: the rest is read by id, and indexing it costs request units on every save. Same as main.bicep.</summary>
    private static ContainerProperties Properties()
    {
        var properties = new ContainerProperties(Container, "/pk");
        properties.IndexingPolicy.IncludedPaths.Add(new IncludedPath { Path = "/pk/?" });
        properties.IndexingPolicy.IncludedPaths.Add(new IncludedPath { Path = "/type/?" });
        properties.IndexingPolicy.ExcludedPaths.Add(new ExcludedPath { Path = "/*" });
        return properties;
    }
}
