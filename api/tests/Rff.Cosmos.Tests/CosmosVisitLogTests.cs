using Microsoft.Extensions.Logging.Abstractions;
using Rff.Domain.Tests;

namespace Rff.Cosmos.Tests;

public class CosmosVisitLogTests(CosmosDatabase database) : IClassFixture<CosmosDatabase>
{
    private static readonly DateTimeOffset At = new(2030, 4, 1, 9, 0, 0, TimeSpan.Zero);
    private readonly CosmosVisitLog log = new(database.League, NullLogger<CosmosVisitLog>.Instance);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Counts_visits_and_forgets_strangers_after_a_month()
    {
        CosmosDatabase.SkipWithoutEmulator();
        var season = TestSeason.Build();
        await database.Store.AddAsync(season with { Coaches = [season.Coaches[0] with { Email = "alex@example.com" }, .. season.Coaches.Skip(1)] }, Token);

        await log.RecordAsync("alex@example.com", true, At, Token);
        await log.RecordAsync(" Alex@Example.com ", true, At.AddMinutes(5), Token);
        await log.RecordAsync("alex@example.com", true, At.AddHours(2), Token);
        await log.RecordAsync("stranger@example.com", false, At, Token);
        Assert.Equal(
            [new Visitor("alex@example.com", At.AddHours(2), 2, true), new Visitor("stranger@example.com", At, 1, false)],
            (await log.ListAsync(Token)).OrderBy(v => v.Email, StringComparer.Ordinal));

        await log.RecordAsync("another@example.com", false, At.AddDays(31), Token);
        Assert.Equal(["alex@example.com", "another@example.com"], (await log.ListAsync(Token)).Select(v => v.Email).Order(StringComparer.Ordinal));
    }
}
