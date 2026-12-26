using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Rff.Cosmos;
using Rff.Data;

namespace Rff.Api.Tests;

public class LeagueStorageTests
{
    // Made up: nothing connects until a store is used.
    private const string Cosmos = "AccountEndpoint=https://localhost:1/;AccountKey=a2V5;";
    private const string Sql = "Server=localhost;Database=x";

    [Fact]
    public void Wont_start_without_somewhere_to_keep_the_league() =>
        Assert.Contains("Nowhere to keep the league", Assert.Throws<InvalidOperationException>(() => StoreFor([])).Message);

    [Fact]
    public void Keeps_it_where_its_told()
    {
        Assert.IsType<SqlSeasonStore>(StoreFor(new() { ["ConnectionStrings:Rff"] = Sql }));
        Assert.IsType<CosmosSeasonStore>(StoreFor(new() { ["ConnectionStrings:Cosmos"] = Cosmos, ["ConnectionStrings:Rff"] = Sql }));
        Assert.IsType<InMemorySeasonStore>(StoreFor(new() { ["League:InMemory"] = "true" }));
    }

    private static ISeasonStore StoreFor(Dictionary<string, string?> settings) => new ServiceCollection()
        .AddLeagueStorage(new ConfigurationBuilder().AddInMemoryCollection(settings).Build())
        .BuildServiceProvider()
        .GetRequiredService<ISeasonStore>();
}
