using Rff.Domain;
using Rff.Domain.Draft;
using Rff.Domain.Tests;

namespace Rff.Data.Tests;

public class SqlPlannedPositionsTests(SqlDatabase database) : IClassFixture<SqlDatabase>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Keeps_each_coachs_plan_through_a_season_save()
    {
        SqlDatabase.SkipWithoutServer();
        var plans = new SqlPlannedPositions(database.Contexts);
        var stored = await database.Store.AddAsync(TestSeason.Build(), Token);
        var year = stored.Season.Year;
        var first = new PlannedPosition("First Player", "ADE", SlotCode.F);
        var second = new PlannedPosition("Second Player", null, SlotCode.F);

        await plans.SaveAsync(year, "alex", first, Token);
        await plans.SaveAsync(year, "alex", second, Token);
        await plans.SaveAsync(year, "billie", first, Token);
        await plans.SaveAsync(year, "alex", first with { Position = SlotCode.M }, Token);
        await database.Store.SaveAsync(stored, stored.Season with { Coaches = [.. stored.Season.Coaches] }, Token);
        Assert.Equal([first with { Position = SlotCode.M }, second], await plans.ListAsync(year, "alex", Token));

        await plans.SaveAsync(year, "alex", new PlannedPosition("First Player", "ADE"), Token);
        Assert.Equal([second], await plans.ListAsync(year, "alex", Token));
        Assert.Equal([first], await plans.ListAsync(year, "billie", Token));
    }
}
