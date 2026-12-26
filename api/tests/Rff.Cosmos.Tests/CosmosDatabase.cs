using Microsoft.Azure.Cosmos;

namespace Rff.Cosmos.Tests;

/// <summary>
/// A throwaway database on the Cosmos DB emulator named by <c>RFF_COSMOS_TESTS</c> (a connection string).
/// Tests skip when it isn't set. Locally: <c>./dev.ps1 -Cosmos</c> starts one.
/// </summary>
public sealed class CosmosDatabase : IAsyncLifetime
{
    private static readonly string? Emulator = Environment.GetEnvironmentVariable("RFF_COSMOS_TESTS");
    private readonly string name = $"RffTests_{Guid.NewGuid():N}";
    private CosmosClient client = null!;

    public CosmosSeasonStore Store { get; private set; } = null!;

    public Container League { get; private set; } = null!;

    public static void SkipWithoutEmulator() => Assert.SkipWhen(Emulator is null, "RFF_COSMOS_TESTS isn't set.");

    public async ValueTask InitializeAsync()
    {
        if (Emulator is null)
        {
            return;
        }

        client = CosmosServices.Client(Emulator);
        League = await client.CreateAsync(name, CancellationToken.None);
        Store = new CosmosSeasonStore(League);
    }

    public async ValueTask DisposeAsync()
    {
        if (Emulator is null)
        {
            return;
        }

        await client.GetDatabase(name).DeleteAsync();
        client.Dispose();
    }
}
