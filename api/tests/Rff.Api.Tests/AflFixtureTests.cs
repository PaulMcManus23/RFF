using System.Net;
using System.Text;
using Microsoft.Extensions.Options;
using Rff.Domain.Tests;

namespace Rff.Api.Tests;

public class AflFixtureTests
{
    private const string TwoRounds = """{"rounds":[{"roundNumber":1,"byes":[]},{"roundNumber":2,"byes":[{"abbreviation":"ADEL","teamType":"MEN"},{"abbreviation":"GCFC"}],"name":"Round 2"}]}""";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    /// <summary>Stands in for the AFL.</summary>
    private sealed class Feed(string rounds) : HttpMessageHandler
    {
        public AflFixture Fixture() => new(new AflFeed(new HttpClient(this)));

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    request.RequestUri!.AbsolutePath switch
                    {
                        "/afl/v2/competitions/1/compseasons" => """{"compSeasons":[{"id":5,"name":"2030 Premiership"}]}""",
                        "/afl/v2/compseasons/5/rounds" => rounds,
                        var other => throw new InvalidOperationException(other),
                    },
                    Encoding.UTF8,
                    "application/json"),
            });
    }

    [Fact]
    public async Task Reads_the_clubs_with_a_bye_by_their_RFF_codes()
    {
        var byes = await new Feed(TwoRounds).Fixture().ByesAsync(2030, Ct);
        Assert.Equal([2], byes.Keys);
        Assert.Equal(["ADE", "GCS"], byes[2]);
    }

    [Theory]
    [InlineData("""{"rounds":[{"roundNumber":1,"byes":[]}]}""", "hasn't said who has a bye in 2030")]
    [InlineData("""{"rounds":[{"roundNumber":1}]}""", "Couldn't read")]
    [InlineData("""{"rounds":[{"roundNumber":1,"byes":[{"abbreviation":"NEW"}]}]}""", "doesn't know: NEW")]
    public async Task Refuses_an_answer_without_byes_or_with_ones_it_cannot_read(string rounds, string message)
    {
        var refused = await Assert.ThrowsAsync<UpstreamException>(() => new Feed(rounds).Fixture().ByesAsync(2030, Ct));
        Assert.Contains(message, refused.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_admin_saves_them_to_the_season_and_a_failure_changes_nothing()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [.. season.Coaches.Select(c => c.Id == "alex" ? c with { Email = "alex@example.com" } : c)] };
        var store = new InMemorySeasonStore([season]);
        LeagueFunctions Functions(string rounds) => new(
            new LeagueService(store, TimeProvider.System, Options.Create(new LeagueOptions { AdminEmails = ["owner@example.com"] }), aflFixture: new Feed(rounds).Fixture()),
            new StaticWebAppsSignIn());

        Assert.Equal(403, Swa.Read(await Functions(TwoRounds).LoadAflByesAsync(Swa.Request("alex@example.com"), 2030, Ct)).Status);
        var (status, body) = Swa.Read(await Functions(TwoRounds).LoadAflByesAsync(Swa.Request("owner@example.com"), 2030, Ct));
        Assert.Equal(200, status);
        Assert.Equal("GCS", body.GetProperty("aflByes").GetProperty("2")[1].GetString());

        Assert.Equal(502, Swa.Read(await Functions("""{"rounds":[]}""").LoadAflByesAsync(Swa.Request("owner@example.com"), 2030, Ct)).Status);
        Assert.Equal(["ADE", "GCS"], (await store.GetAsync(2030, Ct))!.Season.AflByes![2]);
    }
}
