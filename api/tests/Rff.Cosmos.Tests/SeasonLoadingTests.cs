using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

public class SeasonLoadingTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Loading_a_season_again_replaces_it_and_keeps_sign_ins_and_notes()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var export = TestSeason.Build();
        var added = await database.Store.LoadAsync(export, replace: true, Token);
        var changed = new ClaimCoach("drew", "drew@example.com").Apply(added.Season).Season;
        changed = new UpdateCoach("alex", new CoachPatch(Paid: true)).Apply(changed).Season;
        await database.Store.SaveAsync(added, changed with { Rounds = [], Players = [] }, Token);
        var jottings = new CosmosJottings(database.League);
        await jottings.SaveAsync(export.Year, "alex", [new JottingChange("A", "ADE", Note: "Mine")], Token);

        await Assert.ThrowsAsync<ConflictException>(() => database.Store.LoadAsync(export, replace: false, Token));
        await database.Store.LoadAsync(export, replace: true, Token);

        var read = (await database.Store.GetAsync(export.Year, Token))!.Season;
        Assert.Equal("drew@example.com", read.Coaches.Single(c => c.Id == "drew").Email);
        SameSeason.Equal(export, read with { Coaches = [.. read.Coaches.Select(c => c.Id == "drew" ? c with { Email = null } : c)] });
        Assert.Single(await jottings.ListAsync(export.Year, "alex", Token));
    }
}
