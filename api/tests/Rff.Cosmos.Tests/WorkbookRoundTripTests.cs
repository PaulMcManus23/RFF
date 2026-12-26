using Rff.Domain.Serialization;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

/// <summary>
/// Stores each exported workbook season and reads it back unchanged. The exports are league data,
/// so they live outside git; these tests skip without them (or without the emulator).
/// </summary>
public class WorkbookRoundTripTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    public static TheoryData<int> Years => [2025, 2026];

    [Theory]
    [MemberData(nameof(Years))]
    public async Task An_exported_season_round_trips(int year)
    {
        CosmosDatabase.SkipWithoutEmulator();
        var file = Path.Combine(DataDir(), $"season-{year}.json");
        Assert.SkipUnless(File.Exists(file), $"{file} isn't here.");
        var json = await File.ReadAllTextAsync(file, TestContext.Current.CancellationToken);
        var season = SeasonJson.Read(json);

        await database.Store.AddAsync(season, TestContext.Current.CancellationToken);
        var read = await database.Store.GetAsync(year, TestContext.Current.CancellationToken);

        SameSeason.Equal(season, read!.Season);
    }

    private static string DataDir()
    {
        var configured = Environment.GetEnvironmentVariable("RFF_DATA_DIR");
        if (configured is not null)
        {
            return configured;
        }

        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "apps", "web")))
        {
            dir = dir.Parent;
        }

        return dir is null ? "" : Path.Combine(dir.FullName, "apps", "web", "public", "data");
    }
}
