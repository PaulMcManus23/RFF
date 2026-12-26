using System.Text.Json;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Lists;
using Rff.Domain.Tests;
using static Rff.Api.Tests.Swa;

namespace Rff.Api.Tests;

public class DraftFunctionsTests
{
    private const string AlexEmail = "alex@example.com";
    private const string BillieEmail = "billie@example.com";
    private readonly LeagueService service;
    private readonly LeagueFunctions functions;

    public DraftFunctionsTests()
    {
        var season = TestSeason.Setup(2);
        season = season with
        {
            Coaches = [.. season.Coaches.Select(c => c.Id switch
            {
                "alex" => c with { Email = AlexEmail, IsAdmin = true },
                "billie" => c with { Email = BillieEmail },
                _ => c,
            })],
        };
        service = new LeagueService(new InMemorySeasonStore([season]), new FakeTimeProvider(), Options.Create(new LeagueOptions()));
        functions = new LeagueFunctions(service, new StaticWebAppsSignIn());
    }

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task An_admin_opens_the_draft_and_coaches_pick_in_turn()
    {
        Assert.Equal(403, Read(await functions.OpenDraftAsync(Request(BillieEmail), 2031, Ct)).Status);
        var (status, opened) = Read(await functions.OpenDraftAsync(Request(AlexEmail), 2031, Ct));
        Assert.Equal(200, status);
        Assert.Equal("drafting", opened.GetProperty("status").GetString());

        var season = await service.GetSeasonAsync(2031, new LeagueUser(AlexEmail, "Alex"), Ct);
        var first = ListRules.AvailablePlayers(season)[0];
        var pick = JsonSerializer.Serialize(new { coachId = "alex", player = new { player = first.Player, club = first.Club } });
        var (picked, body) = Read(await functions.MakePickAsync(Request(AlexEmail, pick), 2031, Ct));
        Assert.Equal(200, picked);
        Assert.Equal(first.Player, body.GetProperty("lists").GetProperty("alex")[0].GetProperty("player").GetString());

        // Billie is next; Billie can't pick for Casey, and a pick out of turn is a broken rule.
        var second = ListRules.AvailablePlayers(season)[1];
        var forCasey = JsonSerializer.Serialize(new { coachId = "casey", player = new { player = second.Player, club = second.Club } });
        Assert.Equal(403, Read(await functions.MakePickAsync(Request(BillieEmail, forCasey), 2031, Ct)).Status);
        var (outOfTurn, error) = Read(await functions.MakePickAsync(Request(AlexEmail, forCasey), 2031, Ct));
        Assert.Equal((400, "It's Billie's pick."), (outOfTurn, error.GetProperty("error").GetString()));
    }

    [Fact]
    public async Task An_admin_undoes_the_last_pick()
    {
        await functions.OpenDraftAsync(Request(AlexEmail), 2031, Ct);
        var season = await service.GetSeasonAsync(2031, new LeagueUser(AlexEmail, "Alex"), Ct);
        var first = ListRules.AvailablePlayers(season)[0];
        await functions.MakePickAsync(Request(AlexEmail, JsonSerializer.Serialize(new { coachId = "alex", player = new { player = first.Player, club = first.Club } })), 2031, Ct);

        Assert.Equal(403, Read(await functions.UndoPickAsync(Request(BillieEmail), 2031, Ct)).Status);
        var (status, body) = Read(await functions.UndoPickAsync(Request(AlexEmail), 2031, Ct));
        Assert.Equal(200, status);
        Assert.Equal(0, body.GetProperty("lists").GetProperty("alex").GetArrayLength());
    }

    [Fact]
    public async Task An_undo_that_names_its_pick_is_409_once_that_pick_has_gone()
    {
        await functions.OpenDraftAsync(Request(AlexEmail), 2031, Ct);
        var season = await service.GetSeasonAsync(2031, new LeagueUser(AlexEmail, "Alex"), Ct);
        var first = ListRules.AvailablePlayers(season)[0];
        await functions.MakePickAsync(Request(AlexEmail, JsonSerializer.Serialize(new { coachId = "alex", player = new { player = first.Player, club = first.Club } })), 2031, Ct);
        var undo = JsonSerializer.Serialize(new { overall = 1, player = first.Player });

        Assert.Equal(200, Read(await functions.UndoNamedPickAsync(Request(AlexEmail, undo), 2031, Ct)).Status);
        var (status, body) = Read(await functions.UndoNamedPickAsync(Request(AlexEmail, undo), 2031, Ct));

        Assert.Equal(409, status);
        Assert.StartsWith("Pick 1 isn't the last pick any more", body.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_admin_resets_the_draft()
    {
        await functions.OpenDraftAsync(Request(AlexEmail), 2031, Ct);
        var season = await service.GetSeasonAsync(2031, new LeagueUser(AlexEmail, "Alex"), Ct);
        var first = ListRules.AvailablePlayers(season)[0];
        await functions.MakePickAsync(Request(AlexEmail, JsonSerializer.Serialize(new { coachId = "alex", player = new { player = first.Player, club = first.Club } })), 2031, Ct);

        Assert.Equal(403, Read(await functions.ResetDraftAsync(Request(BillieEmail), 2031, Ct)).Status);
        var (status, body) = Read(await functions.ResetDraftAsync(Request(AlexEmail), 2031, Ct));
        Assert.Equal(200, status);
        Assert.Equal("setup", body.GetProperty("status").GetString());
        Assert.Equal(0, body.GetProperty("lists").GetProperty("alex").GetArrayLength());
    }

    [Fact]
    public async Task An_admin_removes_a_coach_while_the_season_is_set_up()
    {
        Assert.Equal(403, Read(await functions.RemoveCoachAsync(Request(BillieEmail), 2031, "billie", Ct)).Status);
        var (status, body) = Read(await functions.RemoveCoachAsync(Request(AlexEmail), 2031, "billie", Ct));
        Assert.Equal(200, status);
        Assert.DoesNotContain(body.GetProperty("coaches").EnumerateArray(), c => c.GetProperty("id").GetString() == "billie");
    }

    [Fact]
    public async Task An_admin_renames_a_coach()
    {
        var rename = JsonSerializer.Serialize(new { name = "Billie Jean" });
        Assert.Equal(403, Read(await functions.RenameCoachAsync(Request(BillieEmail, rename), 2031, "billie", Ct)).Status);
        var (status, body) = Read(await functions.RenameCoachAsync(Request(AlexEmail, rename), 2031, "billie", Ct));
        Assert.Equal(200, status);
        Assert.Contains(body.GetProperty("coaches").EnumerateArray(), c => c.GetProperty("name").GetString() == "Billie Jean");
    }

    [Fact]
    public async Task Negotiate_says_when_live_updates_are_not_set_up()
    {
        var live = new LiveFunctions(service, new StaticWebAppsSignIn());

        var (status, body) = Read(await live.NegotiateAsync(Request(BillieEmail), Ct));

        Assert.Equal((404, "Live updates aren't set up."), (status, body.GetProperty("error").GetString()));
        Assert.Equal(401, Read(await live.NegotiateAsync(Request(null), Ct)).Status);
    }

    [Fact]
    public async Task SignalR_hands_out_a_token_for_the_league_hub()
    {
        // A made-up service: the token is signed locally with its access key, nothing is sent.
        var key = Convert.ToBase64String(new byte[32]);
        await using var live = new SignalRLiveUpdates($"Endpoint=https://rff-test.service.signalr.net;AccessKey={key};Version=1.0;", NullLogger<SignalRLiveUpdates>.Instance);

        var connection = await live.ConnectAsync(new LeagueUser(BillieEmail, "Billie"), Ct);

        Assert.Equal("https://rff-test.service.signalr.net/client/?hub=league", connection!.Url);
        var payload = JsonDocument.Parse(Base64Url(connection.AccessToken.Split('.')[1])).RootElement;
        Assert.Equal("https://rff-test.service.signalr.net/client/?hub=league", payload.GetProperty("aud").GetString());
        Assert.False(payload.TryGetProperty("nameid", out _));
    }

    [Fact]
    public async Task A_failed_announcement_never_fails_the_save()
    {
        var key = Convert.ToBase64String(new byte[32]);
        await using var live = new SignalRLiveUpdates($"Endpoint=http://127.0.0.1:9;AccessKey={key};Version=1.0;", NullLogger<SignalRLiveUpdates>.Instance);
        var started = TimeProvider.System.GetTimestamp();

        await live.SeasonChangedAsync(2031, Ct);

        Assert.True(TimeProvider.System.GetElapsedTime(started) < TimeSpan.FromSeconds(30));
    }

    private static byte[] Base64Url(string s) =>
        Convert.FromBase64String(s.Replace('-', '+').Replace('_', '/') + new string('=', (4 - (s.Length % 4)) % 4));

    [Fact]
    public async Task Planned_positions_are_seen_only_by_the_coach_whose_plan_it_is()
    {
        var season = await service.GetSeasonAsync(2031, new LeagueUser(BillieEmail, "Billie"), Ct);
        var player = season.Players[0];
        var position = season.Settings.Slots[0];
        var body = JsonSerializer.Serialize(new { player = player.Player, club = player.Club, position = position.ToString() });

        var (status, saved) = Read(await functions.SavePlannedPositionAsync(Request(BillieEmail, body), 2031, Ct));

        Assert.Equal(200, status);
        Assert.Equal(player.Player, saved[0].GetProperty("player").GetString());
        Assert.Equal(position.ToString(), saved[0].GetProperty("position").GetString());
        Assert.Equal(1, Read(await functions.PlannedPositionsAsync(Request(BillieEmail), 2031, Ct)).Body.GetArrayLength());
        // Alex is an admin, and still sees only their own.
        Assert.Equal(0, Read(await functions.PlannedPositionsAsync(Request(AlexEmail), 2031, Ct)).Body.GetArrayLength());
        Assert.Equal(403, Read(await functions.PlannedPositionsAsync(Request("stranger@example.com"), 2031, Ct)).Status);
        Assert.Equal(401, Read(await functions.PlannedPositionsAsync(Request(null), 2031, Ct)).Status);
        Assert.Equal(400, Read(await functions.SavePlannedPositionAsync(Request(BillieEmail, "{}"), 2031, Ct)).Status);
    }

    [Fact]
    public async Task Jottings_are_changed_a_part_at_a_time_and_seen_only_by_their_coach()
    {
        await functions.SaveJottingsAsync(Request(BillieEmail, """[{"player":"A","club":"ADE","wished":true,"rank":1.5,"positions":["F","M"]}]"""), 2031, Ct);
        var (status, saved) = Read(await functions.SaveJottingsAsync(Request(BillieEmail, """[{"player":"A","club":"ADE","note":"Quick"}]"""), 2031, Ct));

        Assert.Equal(200, status);
        Assert.Equal(
            """{"player":"A","club":"ADE","note":"Quick","positions":["F","M"],"smokie":false,"wished":true,"rank":1.5}""",
            JsonSerializer.Serialize(Assert.Single(saved.EnumerateArray())));
        Assert.Equal(1, Read(await functions.JottingsAsync(Request(BillieEmail), 2031, Ct)).Body.GetArrayLength());
        Assert.Equal(0, Read(await functions.JottingsAsync(Request(AlexEmail), 2031, Ct)).Body.GetArrayLength());
        Assert.Equal(403, Read(await functions.JottingsAsync(Request("stranger@example.com"), 2031, Ct)).Status);
        Assert.Equal(401, Read(await functions.JottingsAsync(Request(null), 2031, Ct)).Status);
        Assert.Equal(400, Read(await functions.SaveJottingsAsync(Request(BillieEmail, "[{}]"), 2031, Ct)).Status);
        Assert.Equal(400, Read(await functions.SaveJottingsAsync(Request(BillieEmail, "[null]"), 2031, Ct)).Status);
    }
}
