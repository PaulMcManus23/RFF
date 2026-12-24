using System.Net;
using System.Text;
using Microsoft.Extensions.Options;
using Rff.Domain.Players;
using Rff.Domain.Tests;

namespace Rff.Api.Tests;

public class AflSquadsTests
{
    // As the feed abbreviates them.
    private static readonly string[] Clubs = ["ADEL", "BL", "COLL", "GCFC", "CARL", "NMFC", "PORT", "WB", "HAW", "GEEL", "STK", "ESS", "SYD", "FRE", "GWS", "RICH", "MELB", "WCE"];

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    /// <summary>Stands in for the AFL: one made-up player a club, whose id is 100 more than the club's.</summary>
    private sealed class Feed : HttpMessageHandler
    {
        public IReadOnlyList<string> Clubs { get; init; } = AflSquadsTests.Clubs;

        public string? Squad { get; init; }

        public HttpStatusCode Status { get; init; } = HttpStatusCode.OK;

        public AflSquads Squads() => new(new AflFeed(new HttpClient(this)));

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!;

            // The real feed turns away a client that gives no name.
            if (request.Headers.UserAgent.Count == 0)
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.Forbidden));
            }

            var team = url.Query.Split("teamId=")[^1].Split('&')[0];
            var body = url.AbsolutePath switch
            {
                "/afl/v2/competitions/1/compseasons" => """{"compSeasons":[{"id":5,"name":"2030 Premiership"},{"id":4,"name":"2029 Premiership"}]}""",
                "/afl/v2/teams" when url.Query.Contains("compSeasonId=5", StringComparison.Ordinal) =>
                    $$"""{"teams":[{"id":99,"abbreviation":"ADEL","teamType":"WOMEN"},{{string.Join(',', Clubs.Select((c, i) => $$"""{"id":{{i}},"abbreviation":"{{c}}","teamType":"MEN"}"""))}}]}""",
                "/afl/v2/squads" => Squad ?? $$$"""{"squad":{"players":[{"player":{"id":{{{100 + int.Parse(team, System.Globalization.CultureInfo.InvariantCulture)}}},"providerId":"CD_I{{{team}}}","firstName":"Test ","surname":"Player{{{team}}}"}}]}}""",
                _ => throw new InvalidOperationException(url.ToString()),
            };
            return Task.FromResult(new HttpResponseMessage(Status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
        }
    }

    [Fact]
    public async Task Reads_every_clubs_players_with_their_ids()
    {
        var players = await new Feed().Squads().GetAsync(2030, Ct);
        Assert.Equal(18, players.Count);
        Assert.Equal(new PoolPlayer("Test Player0", "ADE") { AflId = 100 }, players[0]);
        Assert.Equal(AflImport.Clubs.Keys.Order(), players.Select(p => p.Club!).Order());
    }

    [Fact]
    public async Task Refuses_lists_that_are_not_complete()
    {
        var noSeason = await Assert.ThrowsAsync<UpstreamException>(() => new Feed().Squads().GetAsync(2031, Ct));
        Assert.Contains("no 2031 season", noSeason.Message, StringComparison.Ordinal);
        var noClub = await Assert.ThrowsAsync<UpstreamException>(() => new Feed { Clubs = [.. Clubs.Skip(1)] }.Squads().GetAsync(2030, Ct));
        Assert.Contains("missing Adelaide", noClub.Message, StringComparison.Ordinal);
        var noPlayers = await Assert.ThrowsAsync<UpstreamException>(() => new Feed { Squad = """{"squad":{"players":[]}}""" }.Squads().GetAsync(2030, Ct));
        Assert.Contains("no 2030 players for", noPlayers.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Says_so_when_the_feed_fails_or_changes()
    {
        await Assert.ThrowsAsync<UpstreamException>(() => new Feed { Status = HttpStatusCode.Forbidden }.Squads().GetAsync(2030, Ct));
        await Assert.ThrowsAsync<UpstreamException>(() => new Feed { Squad = """{"squad":{"players":[{"player":{"id":1}}]}}""" }.Squads().GetAsync(2030, Ct));
    }

    [Fact]
    public async Task Only_admins_can_fetch_and_a_failure_is_a_502()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [.. season.Coaches.Select(c => c.Id == "alex" ? c with { Email = "alex@example.com" } : c)] };
        LeagueFunctions Functions(Feed feed) => new(
            new LeagueService(new InMemorySeasonStore([season]), TimeProvider.System, Options.Create(new LeagueOptions { AdminEmails = ["owner@example.com"] }), squads: feed.Squads()),
            new StaticWebAppsSignIn());

        var (status, body) = Swa.Read(await Functions(new Feed()).AflSquadsAsync(Swa.Request("owner@example.com"), 2030, Ct));
        Assert.Equal((200, 18), (status, body.GetArrayLength()));
        Assert.Equal(100, body[0].GetProperty("aflId").GetInt32());
        Assert.Equal(403, Swa.Read(await Functions(new Feed()).AflSquadsAsync(Swa.Request("alex@example.com"), 2030, Ct)).Status);
        Assert.Equal(502, Swa.Read(await Functions(new Feed { Status = HttpStatusCode.Forbidden }).AflSquadsAsync(Swa.Request("owner@example.com"), 2030, Ct)).Status);
    }
}
