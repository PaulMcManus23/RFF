using Rff.Domain;
using Rff.Domain.Draft;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

public class CosmosJottingsTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Keeps_each_coachs_jottings_and_changes_only_what_it_is_told()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var jottings = new CosmosJottings(database.League);
        var stored = await database.Store.AddAsync(TestSeason.Build(), Token);
        var year = stored.Season.Year;

        await jottings.SaveAsync(year, "alex", [new("A", "ADE", Wished: true, Rank: 1), new("B", Wished: true, Rank: 2)], Token);
        await jottings.SaveAsync(year, "billie", [new("A", "ADE", Note: "Mine")], Token);
        await jottings.SaveAsync(year, "alex", [new("A", "ADE", Positions: [SlotCode.F, SlotCode.EM])], Token);
        await jottings.SaveAsync(year, "alex", [new("A", "ADE", Note: "Quick"), new("B", Smokie: true, Rank: 0.5)], Token);
        await database.Store.SaveAsync(stored, stored.Season with { Coaches = [.. stored.Season.Coaches] }, Token);

        var alex = await jottings.ListAsync(year, "alex", Token);
        Assert.Equal(["B", "A"], alex.Select(j => j.Player));
        Assert.Equal((null, true, true, 0.5), (alex[0].Club, alex[0].Smokie, alex[0].Wished, alex[0].Rank));
        Assert.Equal(("ADE", "Quick", true), (alex[1].Club, alex[1].Note, alex[1].Wished));
        Assert.Equal([SlotCode.F, SlotCode.EM], alex[1].Positions);

        await jottings.SaveAsync(year, "alex", [new("B", Smokie: false, Wished: false), new("Nobody", Rank: 3)], Token);
        Assert.Equal("A", Assert.Single(await jottings.ListAsync(year, "alex", Token)).Player);
        Assert.Equal("Mine", Assert.Single(await jottings.ListAsync(year, "billie", Token)).Note);
    }

    [Fact]
    public async Task Two_devices_adding_the_same_player_at_once_both_count()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var jottings = new CosmosJottings(database.League);
        var season = TestSeason.Build();
        var year = (await database.Store.AddAsync(season with { Year = season.Year + 1 }, Token)).Season.Year;

        await Task.WhenAll(
            jottings.SaveAsync(year, "alex", [new("A", Note: "Quick")], Token),
            jottings.SaveAsync(year, "alex", [new("A", Smokie: true)], Token));

        var saved = Assert.Single(await jottings.ListAsync(year, "alex", Token));
        Assert.Equal(("Quick", true), (saved.Note, saved.Smokie));
    }
}
