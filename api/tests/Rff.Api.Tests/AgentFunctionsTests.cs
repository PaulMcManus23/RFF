using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Serialization;
using Rff.Domain.Tests;

namespace Rff.Api.Tests;

/// <summary>The endpoints Claude calls through the MCP server, with nothing but an API token.</summary>
public class AgentFunctionsTests
{
    private const string OwnerEmail = "owner@example.com";
    private static readonly string[] SignedIn = ["authenticated"];
    private readonly (string Token, string Hash) key = AgentTokens.Create();
    private readonly AgentFunctions functions;

    public AgentFunctionsTests()
    {
        var options = Options.Create(new LeagueOptions { AdminEmails = [OwnerEmail], AgentTokenHashes = [key.Hash] });
        var service = new LeagueService(new InMemorySeasonStore([TestSeason.Build()]), new FakeTimeProvider(), options);
        functions = new AgentFunctions(service, new AgentTokenSignIn(options));
    }

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static HttpRequest Request(string? token, string body = "", string? swaAdmin = null)
    {
        var context = new DefaultHttpContext();
        if (token is not null)
        {
            context.Request.Headers[AgentTokenSignIn.Header] = token;
        }

        if (swaAdmin is not null)
        {
            var principal = JsonSerializer.Serialize(new { userDetails = swaAdmin, userRoles = SignedIn });
            context.Request.Headers[StaticWebAppsSignIn.Header] = Convert.ToBase64String(Encoding.UTF8.GetBytes(principal));
        }

        context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(body));
        return context.Request;
    }

    private static int Status(IActionResult result) => Assert.IsType<ContentResult>(result).StatusCode ?? 200;

    private static Season Season(IActionResult result) => SeasonJson.Read(Assert.IsType<ContentResult>(result).Content!);

    [Fact]
    public async Task Without_a_valid_token_everything_is_401()
    {
        Assert.Equal(401, Status(await functions.SeasonAsync(Request(null), 2030, Ct)));
        Assert.Equal(401, Status(await functions.SeasonAsync(Request("rff_" + new string('x', 43)), 2030, Ct)));
        Assert.Equal(401, Status(await functions.SeasonsAsync(Request(null), Ct)));
    }

    [Fact]
    public async Task A_web_sign_in_is_not_enough_for_the_agent_routes()
    {
        Assert.Equal(401, Status(await functions.SeasonAsync(Request(null, swaAdmin: OwnerEmail), 2030, Ct)));
    }

    [Fact]
    public async Task With_the_token_Claude_reads_seasons()
    {
        Assert.Equal(200, Status(await functions.SeasonsAsync(Request(key.Token), Ct)));
        Assert.Equal(2030, Season(await functions.SeasonAsync(Request(key.Token), 2030, Ct)).Year);
    }

    [Fact]
    public async Task Claude_enters_scores_and_the_log_says_so()
    {
        var result = await functions.SaveScoresAsync(Request(key.Token, """[{"match":0,"side":"away","slot":2,"points":77}]"""), 2030, 3, Ct);

        var season = Season(result);
        Assert.Equal(77, season.Rounds[2].Matches[0].AwayLineup[2].Points);
        Assert.Equal("Claude", season.Audit[0].By);
    }

    [Fact]
    public async Task Claude_previews_then_imports_the_afl_list()
    {
        var preview = await functions.PreviewPlayersAsync(Request(key.Token, "Player 1, COL\nNew Kid, GEE"), 2030, Ct);
        Assert.Equal(200, Status(preview));

        var import = await functions.ImportPlayersAsync(Request(key.Token, """{"rows":[{"player":"Player 1","club":"COL"},{"player":"New Kid","club":"GEE"}]}"""), 2030, Ct);

        Assert.Equal(200, Status(import));
        Assert.Contains(new PoolPlayer("New Kid", "GEE"), Season(import).Players);
    }
}
