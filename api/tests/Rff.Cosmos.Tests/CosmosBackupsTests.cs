using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Players;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

public class CosmosBackupsTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static readonly DateTimeOffset At = new(2030, 4, 1, 9, 0, 0, TimeSpan.FromHours(10));

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>A bit of everything, with someone who coached once and isn't in a season now.</summary>
    internal static LeagueBackup Everything()
    {
        // A sign-in is the person's, so it's in every season they're in.
        var claim = new ClaimCoach("drew", "drew@example.com");
        var season = claim.Apply(TestSeason.Build()).Season;
        return new(
            [season, claim.Apply(TestSeason.Drafting(6, 3)).Season],
            [.. season.Coaches.Select(c => new PersonBackup(c.PersonId, c.Name, c.Email)), new PersonBackup("gone", "Gone", "gone@example.com")],
            [new(season.Year, "alex", [new Jotting("B", null, "Second", [SlotCode.F, SlotCode.EM], true, true, 2), new Jotting("A", "ADE", "", [], false, true, 1)])],
            [new("stranger@example.com", At, 3), new("Drew@example.com", At.AddDays(1), 1)],
            [new(2030, new(0, 5, At), [new PlayerGame("M1", 3, "Player 3", "GEE", 1, 1, 20, 4, 0, 5)]), new(2029, new(7, 9, At), [])]);
    }

    [Fact]
    public async Task Everything_comes_back_as_it_was_and_only_goes_in_an_empty_store()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var backups = new CosmosBackups(database.League);
        var everything = Everything();

        await backups.RestoreAsync(LeagueBackup.Read(everything.Write()), Token);

        var stored = await backups.ReadAsync(Token);
        Assert.Empty(everything.DifferencesFrom(stored));
        Assert.Equal(everything.Write(), stored.Write());
        Assert.True(await database.Store.IsMemberAsync("gone@example.com", Token));
        await Assert.ThrowsAsync<ConflictException>(() => backups.RestoreAsync(everything, Token));

        // A change since shows up, without saying what it was.
        var season = (await database.Store.GetAsync(2030, Token))!;
        await database.Store.SaveAsync(season, new UpdateCoach("alex", new CoachPatch(Paid: true)).Apply(season.Season).Season, Token);
        await new CosmosJottings(database.League).SaveAsync(2030, "alex", [new JottingChange("A", "ADE", Note: "New")], Token);
        Assert.Equal(["season 2030", "2030 draft notes"], everything.DifferencesFrom(await backups.ReadAsync(Token)));

        await backups.EmptyAsync(Token);
        Assert.Empty(await database.Store.YearsAsync(Token));
        await backups.RestoreAsync(everything, Token);
        Assert.Empty(everything.DifferencesFrom(await backups.ReadAsync(Token)));
    }
}
