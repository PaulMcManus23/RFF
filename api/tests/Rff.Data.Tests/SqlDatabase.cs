using Microsoft.EntityFrameworkCore;

namespace Rff.Data.Tests;

/// <summary>
/// A throwaway database on the SQL Server named by <c>RFF_SQL_TESTS</c> (a connection string without
/// a database). Tests skip when it isn't set, as in CI. Locally: <c>./dev.ps1 -Sql</c> starts one.
/// </summary>
public sealed class SqlDatabase : IAsyncLifetime
{
    private static readonly string? Server = Environment.GetEnvironmentVariable("RFF_SQL_TESTS");
    private readonly string name = $"RffTests_{Guid.NewGuid():N}";

    public SqlSeasonStore Store { get; private set; } = null!;

    public IDbContextFactory<RffDbContext> Contexts { get; private set; } = null!;

    public static void SkipWithoutServer() => Assert.SkipWhen(Server is null, "RFF_SQL_TESTS isn't set.");

    public async ValueTask InitializeAsync()
    {
        if (Server is null)
        {
            return;
        }

        var options = new DbContextOptionsBuilder<RffDbContext>();
        DataServices.Configure(options, $"{Server};Database={name}");
        Contexts = new Factory(options.Options);
        await using var db = await Contexts.CreateDbContextAsync();
        await db.Database.MigrateAsync();
        Store = new SqlSeasonStore(Contexts);
    }

    public async ValueTask DisposeAsync()
    {
        if (Server is null)
        {
            return;
        }

        await using var db = await Contexts.CreateDbContextAsync();
        await db.Database.EnsureDeletedAsync();
    }

    private sealed class Factory(DbContextOptions<RffDbContext> options) : IDbContextFactory<RffDbContext>
    {
        public RffDbContext CreateDbContext() => new(options);
    }
}
