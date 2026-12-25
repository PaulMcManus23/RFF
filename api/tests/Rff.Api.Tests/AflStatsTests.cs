using System.Net;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Players;
using Rff.Domain.Tests;

namespace Rff.Api.Tests;

public class AflStatsTests
{
    private static readonly string[] Clubs = ["ADEL", "BL", "COLL", "GCFC", "CARL", "NMFC", "PORT", "WB", "HAW", "GEEL", "STK", "ESS", "SYD", "FRE", "GWS", "RICH", "MELB", "WCE"];

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    /// <summary>Round 1 has a finished match (player 0 v player 1) and one under way; round 2 hasn't started; round 3 is a final; in round 4 they play twice.</summary>
    private sealed class Feed : HttpMessageHandler
    {
        public int SquadCalls { get; private set; }

        public string Away { get; set; } = Line("CD_I1", 0);

        public AflStats Stats() => new(new AflFeed(new HttpClient(this)));

        public static string Line(string id, int goals) =>
            $$$$"""{"player":{"jumperNumber":3,"player":{"player":{"playerId":"{{{{id}}}}"}}},"teamId":"CD_T1","playerStats":{"stats":{"goals":{{{{goals}}}}.0,"behinds":1.0,"disposals":20.0,"tackles":4.0,"hitouts":0.0,"marks":5.0,"kicks":9.0}}}""";

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!;
            var team = url.Query.Split("teamId=")[^1].Split('&')[0];
            SquadCalls += url.AbsolutePath.EndsWith("/squads", StringComparison.Ordinal) ? 1 : 0;
            var signed = request.Headers.TryGetValues("x-media-mis-token", out var token) && token.Single() == "visitor";
            var body = url.AbsolutePath switch
            {
                "/afl/v2/competitions/1/compseasons" => """{"compSeasons":[{"id":5,"name":"2030 Premiership"}]}""",
                "/afl/v2/teams" => $$"""{"teams":[{{string.Join(',', Clubs.Select((c, i) => $$"""{"id":{{i}},"abbreviation":"{{c}}","teamType":"MEN"}"""))}}]}""",
                "/afl/v2/squads" => $$$"""{"squad":{"players":[{"player":{"id":10{{{team}}},"providerId":"CD_I{{{team}}}","firstName":"Test","surname":"Player{{{team}}}"}}]}}""",
                "/afl/v2/matches" => """
                    {"matches":[
                      {"providerId":"M1","status":"CONCLUDED","round":{"roundNumber":1,"name":"Round 1"}},
                      {"providerId":"M2","status":"LIVE","round":{"roundNumber":1,"name":"Round 1"}},
                      {"providerId":"M3","status":"SCHEDULED","round":{"roundNumber":2,"name":"Round 2"}},
                      {"providerId":"M4","status":"CONCLUDED","round":{"roundNumber":3,"name":"Wildcard Finals"}},
                      {"providerId":"M5","status":"CONCLUDED","round":{"roundNumber":4,"name":"Round 4"}},
                      {"providerId":"M6","status":"CONCLUDED","round":{"roundNumber":4,"name":"Round 4"}}]}
                    """,
                "/cfs/afl/WMCTok" when request.Method == HttpMethod.Post => """{"token":"visitor"}""",
                "/cfs/afl/playerStats/match/M1" or "/cfs/afl/playerStats/match/M5" or "/cfs/afl/playerStats/match/M6" when signed => $$"""{"homeTeamPlayerStats":[{{Line("CD_I0", 3)}}],"awayTeamPlayerStats":[{{Away}}]}""",
                _ => null,
            };
            return Task.FromResult(new HttpResponseMessage(body is null ? HttpStatusCode.Forbidden : HttpStatusCode.OK) { Content = new StringContent(body ?? "", Encoding.UTF8, "application/json") });
        }
    }

    [Fact]
    public async Task Lists_the_rounds_and_how_many_matches_are_over() =>
        Assert.Equal([new AflRound(1, "Round 1", 2, 1), new AflRound(2, "Round 2", 1, 0), new AflRound(4, "Round 4", 2, 2)], await new Feed().Stats().RoundsAsync(2030, Ct));

    [Fact]
    public async Task Leaves_out_the_finals() =>
        await Assert.ThrowsAsync<NotFoundException>(() => new Feed().Stats().RoundAsync(2030, 3, Ct));

    [Fact]
    public async Task Reads_finished_matches_by_the_ids_profiles_use()
    {
        var round = await new Feed().Stats().RoundAsync(2030, 1, Ct);
        Assert.Equal(
            [new PlayerGame("M1", 100, "Test Player0", "ADE", 3, 1, 20, 4, 0, 5), new PlayerGame("M1", 101, "Test Player1", "BRI", 0, 1, 20, 4, 0, 5)],
            round.Games);
    }

    [Fact]
    public async Task Keeps_both_games_when_a_club_plays_twice_in_a_round() =>
        Assert.Equal([("M5", 100), ("M5", 101), ("M6", 100), ("M6", 101)], (await new Feed().Stats().RoundAsync(2030, 4, Ct)).Games.Select(g => (g.MatchId, g.AflId)));

    [Fact]
    public async Task Reads_the_club_lists_once_until_someone_new_plays()
    {
        var feed = new Feed();
        var stats = feed.Stats();
        await stats.RoundAsync(2030, 1, Ct);
        await stats.RoundAsync(2030, 1, Ct);
        Assert.Equal(18, feed.SquadCalls);

        feed.Away = Feed.Line("CD_I99", 1);
        var unknown = await Assert.ThrowsAsync<UpstreamException>(() => stats.RoundAsync(2030, 1, Ct));
        Assert.Contains("CD_I99", unknown.Message, StringComparison.Ordinal);
        Assert.Equal(36, feed.SquadCalls);
    }

    [Fact]
    public async Task Refuses_a_finished_match_without_stats()
    {
        await Assert.ThrowsAsync<UpstreamException>(() => new Feed { Away = "" }.Stats().RoundAsync(2030, 1, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => new Feed().Stats().RoundAsync(2030, 9, Ct));
    }

    [Fact]
    public async Task Coaches_load_a_round_and_a_failure_keeps_what_is_stored()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [.. season.Coaches.Select(c => c.Id == "alex" ? c with { Email = "alex@example.com" } : c)] };
        var feed = new Feed();
        var store = new InMemoryPlayerStats();
        var league = new LeagueService(new InMemorySeasonStore([season]), TimeProvider.System, Options.Create(new LeagueOptions()));
        var clock = new FakeTimeProvider(new DateTimeOffset(2030, 4, 1, 9, 0, 0, TimeSpan.Zero));
        var functions = new StatsFunctions(league, new PlayerStatsService(league, feed.Stats(), store, clock), new StaticWebAppsSignIn());

        Assert.Equal(403, Swa.Read(await functions.LoadAsync(Swa.Request("stranger@example.com"), 2030, 1, Ct)).Status);
        Assert.Equal(400, Swa.Read(await functions.LoadAsync(Swa.Request("alex@example.com"), 2030, 2, Ct)).Status);
        Assert.Equal(200, Swa.Read(await functions.LoadAsync(Swa.Request("alex@example.com"), 2030, 1, Ct)).Status);

        Assert.Equal(403, Swa.Read(await functions.GamesAsync(Swa.Request("stranger@example.com"), 2030, 1, Ct)).Status);
        var (_, games) = Swa.Read(await functions.GamesAsync(Swa.Request("alex@example.com"), 2030, 1, Ct));
        Assert.Equal((100, "ADE", 3, "M1"), (games[0].GetProperty("aflId").GetInt32(), games[0].GetProperty("club").GetString(), games[0].GetProperty("goals").GetInt32(), games[0].GetProperty("matchId").GetString()));

        feed.Away = "";
        Assert.Equal(502, Swa.Read(await functions.LoadAsync(Swa.Request("alex@example.com"), 2030, 1, Ct)).Status);
        Assert.Equal(2, (await store.GamesAsync(2030, 1, Ct)).Count);

        var (_, rounds) = Swa.Read(await functions.RoundsAsync(Swa.Request("alex@example.com"), 2030, Ct));
        Assert.Equal((1, 1, 2), (rounds[0].GetProperty("loaded").GetInt32(), rounds[0].GetProperty("finished").GetInt32(), rounds[0].GetProperty("matches").GetInt32()));
        Assert.Equal(clock.GetUtcNow(), rounds[0].GetProperty("fetchedAt").GetDateTimeOffset());
        Assert.False(rounds[1].TryGetProperty("fetchedAt", out _));
    }

    [Fact]
    public async Task Members_see_last_years_form_until_a_round_is_loaded()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [.. season.Coaches.Select(c => c.Id == "alex" ? c with { Email = "alex@example.com" } : c)] };
        var store = new InMemoryPlayerStats();
        var league = new LeagueService(new InMemorySeasonStore([season]), TimeProvider.System, Options.Create(new LeagueOptions()));
        var functions = new StatsFunctions(league, new PlayerStatsService(league, new Feed().Stats(), store, TimeProvider.System), new StaticWebAppsSignIn());
        PlayerGame Game(int goals) => new("M1", 1, "Test Player", "GEE", goals, 0, 20, 4, 0, 5);
        var at = DateTimeOffset.UnixEpoch;
        await store.SaveAsync(season.Year - 1, new(1, 9, at), [Game(2)], Ct);
        await store.SaveAsync(season.Year - 1, new(2, 9, at), [], Ct);

        Assert.Equal(403, Swa.Read(await functions.FormAsync(Swa.Request("stranger@example.com"), season.Year, Ct)).Status);
        Assert.Equal(403, Swa.Read(await functions.PlayerSeasonAsync(Swa.Request("stranger@example.com"), season.Year, 1, Ct)).Status);

        var (_, form) = Swa.Read(await functions.FormAsync(Swa.Request("alex@example.com"), season.Year, Ct));
        Assert.Equal((season.Year - 1, 2), (form.GetProperty("year").GetInt32(), form.GetProperty("rounds").GetInt32()));
        Assert.Equal(2, form.GetProperty("players")[0].GetProperty("total").GetProperty("goals").GetInt32());
        Assert.False(form.GetProperty("players")[0].GetProperty("total").TryGetProperty("behinds", out _));

        var (_, rounds) = Swa.Read(await functions.PlayerSeasonAsync(Swa.Request("alex@example.com"), season.Year, 1, Ct));
        Assert.Equal(5, rounds.GetProperty("rounds")[0].GetProperty("stats").GetProperty("marks").GetInt32());
        Assert.False(rounds.GetProperty("rounds")[1].TryGetProperty("stats", out _));

        await store.SaveAsync(season.Year, new(0, 1, at), [Game(4)], Ct);
        (_, form) = Swa.Read(await functions.FormAsync(Swa.Request("alex@example.com"), season.Year, Ct));
        Assert.Equal((season.Year, 1), (form.GetProperty("year").GetInt32(), form.GetProperty("rounds").GetInt32()));
    }
}
