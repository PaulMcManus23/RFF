using System.Net;
using System.Text.Json;
using Rff.Domain.Commands;
using Rff.Domain.Fixtures;
using Rff.Domain.Serialization;
using Rff.Domain.Tests;

namespace Rff.Mcp.Tests;

public class McpToolsTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    /// <summary>The test season with real names in round 3: each slot is "{coach} {i}" from a different club.</summary>
    private static Season Named()
    {
        var season = TestSeason.Build();
        IReadOnlyList<Slot> Team(string coach) => [.. TestSeason.Slots.Select((pos, i) => new Slot(pos, $"{coach} {i}", i % 2 == 0 ? "GEE" : "SYD", null))];
        var round3 = season.Rounds[2] with
        {
            Matches = [.. season.Rounds[2].Matches.Select(m => m with { HomeLineup = Team(m.Home), AwayLineup = Team(m.Away!) })],
        };

        // Billie has a namesake at another club: "alex 1" (SYD) and a second "alex 1" at GEE in billie's team.
        var billieTeam = round3.Matches[1].HomeLineup.ToList();
        billieTeam[1] = billieTeam[1] with { Player = "alex 1", Club = "GEE" };
        round3 = round3 with { Matches = [round3.Matches[0], round3.Matches[1] with { HomeLineup = billieTeam }] };
        return season with { Rounds = [season.Rounds[0], season.Rounds[1], round3] };
    }

    [Fact]
    public void Scores_are_matched_to_the_slot_each_player_was_named_in()
    {
        var match = ScoreMatcher.Match(Named(), 3, [new PlayerScore("DREW 4", Points: 88), new PlayerScore("casey 7", Dnp: true)]);

        Assert.Empty(match.Unmatched);
        var drew = Assert.Single(match.Edits, e => e.Slot == 4);
        Assert.Equal((0, MatchSide.Away, 88), (drew.Match, drew.Side, drew.Points));
        var casey = Assert.Single(match.Edits, e => e.Slot == 7);
        Assert.Equal((1, MatchSide.Away, true, false), (casey.Match, casey.Side, casey.Dnp, casey.HasPoints));
    }

    [Fact]
    public void Unknown_or_shared_names_are_reported_not_guessed()
    {
        var match = ScoreMatcher.Match(Named(), 3, [new PlayerScore("Nobody", Points: 50), new PlayerScore("alex 1", Points: 60)]);

        Assert.Empty(match.Edits);
        Assert.Equal(["Nobody: not in any team this round", "alex 1: in 2 teams; give the club"], match.Unmatched);
    }

    [Fact]
    public void A_club_tells_namesakes_apart_by_code_or_name()
    {
        var match = ScoreMatcher.Match(Named(), 3, [new PlayerScore("alex 1", "Geelong", 60)]);

        var edit = Assert.Single(match.Edits);
        Assert.Equal((1, MatchSide.Home, 1), (edit.Match, edit.Side, edit.Slot));
    }

    [Fact]
    public async Task Enter_scores_sends_the_matched_edits_and_reports_back()
    {
        var api = new FakeApi(Named());
        var tools = new RffTools(api.Client());

        var reply = await tools.EnterScoresAsync(2030, 3, [new PlayerScore("drew 4", Points: 88), new PlayerScore("Nobody", Points: 1)], cancellationToken: Ct);

        var put = Assert.Single(api.Calls, c => c.Method == HttpMethod.Put);
        Assert.Equal("/api/agent/seasons/2030/rounds/3/scores", put.Path);
        Assert.Equal("""[{"match":0,"side":"away","slot":4,"points":88,"player":"drew 4","club":"GEE","was":{}}]""", put.Body);
        Assert.Contains("Saved: Round 3: 2 scores updated.", reply, StringComparison.Ordinal);
        Assert.Contains("Nobody: not in any team this round", reply, StringComparison.Ordinal);
    }

    [Fact]
    public async Task For_a_season_that_takes_stats_Claude_sends_stats_and_sees_the_points()
    {
        var api = new FakeApi(Named() with { Settings = CreateSeason.DefaultSettings });
        var tools = new RffTools(api.Client());

        var reply = await tools.EnterScoresAsync(2030, 3, [new PlayerScore("drew 4", Disposals: 25), new PlayerScore("drew 0", Goals: 2, Behinds: 1)], cancellationToken: Ct);

        var put = Assert.Single(api.Calls, c => c.Method == HttpMethod.Put);
        Assert.Equal("""[{"match":0,"side":"away","slot":4,"stats":{"disposals":25},"player":"drew 4","club":"GEE","was":{}},{"match":0,"side":"away","slot":0,"stats":{"goals":2,"behinds":1},"player":"drew 0","club":"GEE","was":{}}]""", put.Body);
        Assert.Contains("drew 4 (drew, M): 25", reply, StringComparison.Ordinal);
        Assert.Contains("drew 0 (drew, F): 13", reply, StringComparison.Ordinal);

        var overview = await tools.SeasonOverviewAsync(2030, Ct);
        Assert.Contains("Points per stat: F goals 6, behinds 1; M disposals 1; T tackles 4; R hitouts 1, marks 2.", overview, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_dry_run_saves_nothing()
    {
        var api = new FakeApi(Named());

        var reply = await new RffTools(api.Client()).EnterScoresAsync(2030, 3, [new PlayerScore("drew 4", Points: 88)], dryRun: true, cancellationToken: Ct);

        Assert.DoesNotContain(api.Calls, c => c.Method == HttpMethod.Put);
        Assert.Contains("Dry run", reply, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_afl_list_is_only_saved_when_asked_and_fully_understood()
    {
        var preview = new
        {
            diff = new { added = new[] { new { player = "New Kid", club = "GEE" } }, moved = Array.Empty<object>(), removed = Array.Empty<object>(), unchanged = 99 },
            errors = Array.Empty<object>(),
            rows = new[] { new { player = "New Kid", club = "GEE" } },
        };
        var api = new FakeApi(TestSeason.Build()) { Preview = _ => JsonSerializer.Serialize(preview, SeasonJson.Options) };
        var tools = new RffTools(api.Client());

        var look = await tools.UpdateAflPlayersAsync(2030, "New Kid, GEE", cancellationToken: Ct);
        Assert.Contains("1 new", look, StringComparison.Ordinal);
        Assert.Contains("Preview only", look, StringComparison.Ordinal);
        Assert.DoesNotContain(api.Calls, c => c.Method == HttpMethod.Put);

        await tools.UpdateAflPlayersAsync(2030, "New Kid, GEE", apply: true, cancellationToken: Ct);
        var put = Assert.Single(api.Calls, c => c.Method == HttpMethod.Put);
        Assert.Equal("/api/agent/seasons/2030/players", put.Path);
        Assert.Equal("""{"rows":[{"player":"New Kid","club":"GEE"}]}""", put.Body);
    }

    [Fact]
    public async Task The_overview_reads_well()
    {
        var reply = await new RffTools(new FakeApi(TestSeason.Build()).Client()).SeasonOverviewAsync(2030, Ct);

        Assert.StartsWith("2030: in-season, team scoring best-of.", reply, StringComparison.Ordinal);
        Assert.Contains("- Round 1 (Round 1), AFL round 1, no lockout time: 32/48 players scored, locked", reply, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Claude_sets_lockouts_from_the_AFL_first_bounce_keeping_each_rounds_AFL_round()
    {
        var season = TestSeason.Build();
        season = season with { Rounds = [season.Rounds[0], season.Rounds[1] with { AflRound = 4 }, season.Rounds[2]] };
        var api = new FakeApi(season);
        var firstBounce = new DateTimeOffset(2030, 3, 21, 19, 40, 0, TimeSpan.FromHours(11));

        await new RffTools(api.Client()).SetLockoutsAsync(2030, [new RoundLockout(1, firstBounce), new RoundLockout(2, null), new RoundLockout(3, firstBounce, AflRound: 5)], Ct);

        var (method, path, body, _) = api.Calls[^1];
        Assert.Equal((HttpMethod.Put, "/api/agent/seasons/2030/lockouts"), (method, path));
        var sent = JsonSerializer.Deserialize<SetLockouts>(body, SeasonJson.Options)!.Lockouts;
        Assert.Equal([new Lockout(1, 1, firstBounce), new Lockout(2, 4, null), new Lockout(3, 5, firstBounce)], sent);
    }

    [Theory]
    [InlineData(HttpStatusCode.Conflict, "Round 3 is locked.", "Round 3 is locked.")]
    [InlineData(HttpStatusCode.Unauthorized, "", "RFF refused the API token.")]
    public async Task Api_errors_reach_Claude_in_words(HttpStatusCode status, string error, string expected)
    {
        var api = new FakeApi(Named()) { Fail = (status, error) };

        var thrown = await Assert.ThrowsAsync<RffApiException>(() => new RffTools(api.Client()).ListSeasonsAsync(Ct));

        Assert.IsType<ModelContextProtocol.McpException>(thrown, exactMatch: false);
        Assert.StartsWith(expected, thrown.Message, StringComparison.Ordinal);
    }
}
