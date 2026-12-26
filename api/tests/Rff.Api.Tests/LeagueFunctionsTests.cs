using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain;
using Rff.Domain.Serialization;
using Rff.Domain.Tests;
using static Rff.Api.Tests.Swa;

namespace Rff.Api.Tests;

/// <summary>Calls the endpoints as Static Web Apps would, over a season kept in memory.</summary>
public class LeagueFunctionsTests
{
    private const string AlexEmail = "alex@example.com";
    private const string OwnerEmail = "owner@example.com";
    private readonly LeagueFunctions functions;

    public LeagueFunctionsTests()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [season.Coaches[0] with { Email = AlexEmail }, .. season.Coaches.Skip(1)] };
        var service = new LeagueService(
            new InMemorySeasonStore([season]),
            new FakeTimeProvider(new DateTimeOffset(2030, 4, 1, 9, 0, 0, TimeSpan.Zero)),
            Options.Create(new LeagueOptions { AdminEmails = [OwnerEmail] }));
        functions = new LeagueFunctions(service, new StaticWebAppsSignIn());
    }

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Nobody_signed_in_gets_401()
    {
        Assert.Equal(401, Read(await functions.SeasonAsync(Request(null), 2030, Ct)).Status);
        Assert.Equal(401, Read(await functions.MeAsync(Request(AlexEmail, roles: ["anonymous"]), Ct)).Status);
    }

    [Fact]
    public async Task A_stranger_is_told_to_get_linked()
    {
        var (status, body) = Read(await functions.SeasonAsync(Request("stranger@example.com"), 2030, Ct));

        Assert.Equal(403, status);
        Assert.Contains("linked", body.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_stranger_claims_a_coach_and_an_admin_resets_it()
    {
        const string casey = "casey@example.com";
        Assert.Equal(401, Read(await functions.UnclaimedCoachesAsync(Request(null), Ct)).Status);
        Assert.Equal(401, Read(await functions.ClaimCoachAsync(Request(null), 2030, "casey", Ct)).Status);
        var unclaimed = Read(await functions.UnclaimedCoachesAsync(Request(casey), Ct)).Body;
        Assert.Contains("""{"year":2030,"coachId":"casey","name":"Casey"}""", unclaimed.GetRawText(), StringComparison.Ordinal);

        Assert.Equal(200, Read(await functions.ClaimCoachAsync(Request(casey), 2030, "casey", Ct)).Status);
        Assert.Equal("casey", Read(await functions.MeAsync(Request(casey), Ct)).Body.GetProperty("seasons")[0].GetProperty("coachId").GetString());
        Assert.Equal(400, Read(await functions.ClaimCoachAsync(Request("late@example.com"), 2030, "casey", Ct)).Status);

        Assert.Equal(403, Read(await functions.ResetSignInAsync(Request(AlexEmail), 2030, "casey", Ct)).Status);
        Assert.Equal(200, Read(await functions.ResetSignInAsync(Request(OwnerEmail), 2030, "casey", Ct)).Status);
        Assert.False(Read(await functions.MeAsync(Request(casey), Ct)).Body.GetProperty("isMember").GetBoolean());
    }

    [Fact]
    public async Task Me_says_which_coach_the_sign_in_is()
    {
        var (status, body) = Read(await functions.MeAsync(Request(AlexEmail, name: "Alex S"), Ct));

        Assert.Equal(200, status);
        Assert.Equal("Alex S", body.GetProperty("name").GetString());
        Assert.True(body.GetProperty("isMember").GetBoolean());
        var season = body.GetProperty("seasons")[0];
        Assert.Equal("alex", season.GetProperty("coachId").GetString());
        Assert.False(season.GetProperty("isAdmin").GetBoolean());
        Assert.Equal("in-season", season.GetProperty("status").GetString());
    }

    [Fact]
    public async Task A_member_reads_the_season_in_the_web_apps_shape()
    {
        var (status, body) = Read(await functions.SeasonAsync(Request(AlexEmail), 2030, Ct));

        Assert.Equal(200, status);
        var season = SeasonJson.Read(body.GetRawText());
        Assert.Equal(2030, season.Year);
        Assert.All(season.Coaches, c => Assert.Null(c.Email));
        Assert.Equal("""[{"year":2030,"status":"in-season"}]""", Read(await functions.SeasonsAsync(Request(AlexEmail), Ct)).Body.GetRawText());
    }

    [Fact]
    public async Task A_missing_season_is_404()
    {
        Assert.Equal(404, Read(await functions.SeasonAsync(Request(AlexEmail), 1999, Ct)).Status);
    }

    [Fact]
    public async Task A_coach_saves_scores_and_the_log_names_them()
    {
        var request = Request(AlexEmail, """[{"match":0,"side":"home","slot":0,"points":150},{"match":1,"side":"away","slot":1,"dnp":true}]""");

        var (status, body) = Read(await functions.SaveScoresAsync(request, 2030, 3, Ct));

        Assert.Equal(200, status);
        var season = SeasonJson.Read(body.GetRawText());
        Assert.Equal(150, season.Rounds[2].Matches[0].HomeLineup[0].Points);
        Assert.True(season.Rounds[2].Matches[1].AwayLineup[1].Dnp);
        Assert.Equal("Alex", season.Audit[0].By);
    }

    [Fact]
    public async Task A_score_someone_else_changed_is_409_with_what_it_is_now()
    {
        var was = TestSeason.Build().Rounds[2].Matches[0].HomeLineup[0];
        string Edit(int points) => JsonSerializer.Serialize(new[] { new { match = 0, side = "home", slot = 0, points, player = was.Player, club = was.Club, was = new { points = was.Points } } });

        Assert.Equal(200, Read(await functions.SaveScoresAsync(Request(AlexEmail, Edit(150)), 2030, 3, Ct)).Status);
        var (status, body) = Read(await functions.SaveScoresAsync(Request(OwnerEmail, Edit(160)), 2030, 3, Ct));

        Assert.Equal(409, status);
        Assert.Contains($"{was.Player} (now 150)", body.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_broken_rule_is_400_with_the_reason()
    {
        var (status, body) = Read(await functions.SaveScoresAsync(Request(AlexEmail, "[]"), 2030, 1, Ct));

        Assert.Equal(400, status);
        Assert.Equal("Round 1 is locked.", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task A_body_that_isnt_json_is_400()
    {
        Assert.Equal(400, Read(await functions.SaveScoresAsync(Request(AlexEmail, "not json"), 2030, 3, Ct)).Status);
        Assert.Equal(400, Read(await functions.SetRoundLockAsync(Request(OwnerEmail, ""), 2030, 3, Ct)).Status);
    }

    [Fact]
    public async Task Locking_a_round_is_for_admins()
    {
        Assert.Equal(403, Read(await functions.SetRoundLockAsync(Request(AlexEmail, """{"locked":true}"""), 2030, 3, Ct)).Status);

        var (status, body) = Read(await functions.SetRoundLockAsync(Request(OwnerEmail, """{"locked":true}"""), 2030, 3, Ct));

        Assert.Equal(200, status);
        Assert.Contains(3, SeasonJson.Read(body.GetRawText()).LockedRounds);
    }

    [Fact]
    public async Task Scheduling_finals_is_for_admins()
    {
        Assert.Equal(403, Read(await functions.ScheduleFinalsAsync(Request(AlexEmail, "{}"), 2030, Ct)).Status);

        var (status, body) = Read(await functions.ScheduleFinalsAsync(Request(OwnerEmail, """{"name":"Qualifying finals"}"""), 2030, Ct));

        Assert.Equal(200, status);
        var season = SeasonJson.Read(body.GetRawText());
        Assert.Equal("Qualifying finals", season.Rounds[^1].Name);
        Assert.Equal(SeasonStatus.Finals, season.Status);
    }

    [Fact]
    public async Task Lockouts_are_set_by_admins_and_close_the_round_to_teams()
    {
        const string body = """{"lockouts":[{"round":3,"aflRound":3,"locksAt":"2030-03-31T08:40:00.000Z"}]}""";
        Assert.Equal(403, Read(await functions.SetLockoutsAsync(Request(AlexEmail, body), 2030, Ct)).Status);

        var (status, json) = Read(await functions.SetLockoutsAsync(Request(OwnerEmail, body), 2030, Ct));

        Assert.Equal(200, status);
        Assert.Equal(new DateTimeOffset(2030, 3, 31, 8, 40, 0, TimeSpan.Zero), SeasonJson.Read(json.GetRawText()).Rounds[2].LocksAt);
    }

    [Fact]
    public async Task The_fixture_cannot_be_remade_once_the_season_starts()
    {
        Assert.Equal(403, Read(await functions.MakeFixtureAsync(Request(AlexEmail, """{"rounds":6}"""), 2030, Ct)).Status);

        var (status, body) = Read(await functions.MakeFixtureAsync(Request(OwnerEmail, """{"rounds":6}"""), 2030, Ct));

        Assert.Equal(400, status);
        Assert.Contains("fixed", body.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_coach_cannot_name_someone_elses_team()
    {
        var body = """{"round":3,"coachId":"billie","picks":[]}""";

        Assert.Equal(403, Read(await functions.SubmitLineupAsync(Request(AlexEmail, body), 2030, Ct)).Status);
    }

    [Fact]
    public async Task An_admin_links_a_coachs_sign_in_and_sees_it()
    {
        var (status, body) = Read(await functions.UpdateCoachAsync(Request(OwnerEmail, """{"email":"billie@example.com"}"""), 2030, "billie", Ct));

        Assert.Equal(200, status);
        Assert.Equal("billie@example.com", SeasonJson.Read(body.GetRawText()).Coaches[1].Email);
    }

    [Fact]
    public async Task A_list_change_goes_through_the_lists_rules()
    {
        var change = """{"coachId":"alex","outPick":"5","incoming":{"player":"Player 99","club":"SYD"},"fromRound":3}""";

        var (status, body) = Read(await functions.ChangeListAsync(Request(AlexEmail, change), 2030, Ct));

        Assert.Equal(200, status);
        Assert.Contains(SeasonJson.Read(body.GetRawText()).Lists["alex"], e => e.Player == "Player 99" && e.Change);
    }

    [Fact]
    public async Task A_body_missing_what_the_command_needs_is_a_bad_request()
    {
        var rename = Read(await functions.RenameCoachAsync(Request(OwnerEmail, "{}"), 2030, "alex", Ct));
        var nullName = Read(await functions.RenameCoachAsync(Request(OwnerEmail, """{"name":null}"""), 2030, "alex", Ct));
        var settings = Read(await functions.SaveSettingsAsync(Request(OwnerEmail, """{"status":"setup"}"""), 2030, Ct));

        Assert.Equal((400, 400, 400), (rename.Status, nullName.Status, settings.Status));
        Assert.StartsWith("The request body isn't valid", settings.Body.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("2030-03-31T19:40:00")]
    [InlineData("2030-03-31")]
    [InlineData("Thursday")]
    public async Task A_lockout_must_say_its_time_zone(string locksAt)
    {
        var body = $$"""{"lockouts":[{"round":3,"aflRound":3,"locksAt":"{{locksAt}}"}]}""";

        var (status, error) = Read(await functions.SetLockoutsAsync(Request(OwnerEmail, body), 2030, Ct));

        Assert.Equal(400, status);
        Assert.Contains("time zone", error.GetProperty("error").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_lockout_in_local_time_is_kept_as_that_moment()
    {
        const string body = """{"lockouts":[{"round":3,"aflRound":3,"locksAt":"2030-03-31T19:40:00+11:00"}]}""";

        var (status, season) = Read(await functions.SetLockoutsAsync(Request(OwnerEmail, body), 2030, Ct));

        Assert.Equal(200, status);
        Assert.Equal(new DateTimeOffset(2030, 3, 31, 8, 40, 0, TimeSpan.Zero), SeasonJson.Read(season.GetRawText()).Rounds[2].LocksAt);
    }

    [Fact]
    public async Task A_field_that_may_be_null_may_be_left_out()
    {
        // The API leaves nulls out of what it sends, so the web app can send a round back without a lockout.
        var body = """{"lockouts":[{"round":3,"aflRound":3}]}""";

        var (status, season) = Read(await functions.SetLockoutsAsync(Request(OwnerEmail, body), 2030, Ct));

        Assert.True(status == 200, season.GetRawText());
        Assert.Null(SeasonJson.Read(season.GetRawText()).Rounds[2].LocksAt);
    }

    [Fact]
    public async Task An_afl_list_is_previewed_before_import()
    {
        var (status, body) = Read(await functions.PreviewPlayersAsync(Request(OwnerEmail, "Player 1, COL\nNew Kid (Geelong)\nnonsense"), 2030, Ct));

        Assert.Equal(200, status);
        Assert.Equal("New Kid", body.GetProperty("diff").GetProperty("added")[0].GetProperty("player").GetString());
        Assert.Equal(1, body.GetProperty("errors").GetArrayLength());
    }

    [Fact]
    public async Task An_admin_starts_next_season()
    {
        var body = """{"year":2031,"returningCoachIds":["alex","billie"],"newCoachNames":["Erin"],"copyRules":true,"copyPlayers":false}""";

        var (status, json) = Read(await functions.CreateSeasonAsync(Request(OwnerEmail, body), 2030, Ct));

        Assert.Equal(201, status);
        var season = SeasonJson.Read(json.GetRawText());
        Assert.Equal(2031, season.Year);
        Assert.Equal(["alex", "billie", "erin"], season.Coaches.Select(c => c.Id));
        Assert.Equal(AlexEmail, season.Coaches[0].Email);
        Assert.Equal(409, Read(await functions.CreateSeasonAsync(Request(OwnerEmail, body), 2030, Ct)).Status);
    }

    [Fact]
    public async Task Members_see_who_has_coached_in_the_league()
    {
        Assert.Equal(403, Read(await functions.PeopleAsync(Request("stranger@example.com"), Ct)).Status);

        var (status, body) = Read(await functions.PeopleAsync(Request(AlexEmail), Ct));

        Assert.Equal(200, status);
        Assert.Equal("""{"personId":"alex","name":"Alex","coachId":"alex","lastSeason":2030}""", body[0].GetRawText());
    }

    [Fact]
    public async Task Opening_the_app_shows_up_in_the_admins_visits()
    {
        await functions.MeAsync(Request(AlexEmail), Ct);
        await functions.MeAsync(Request("stranger@example.com"), Ct);

        Assert.Equal(403, Read(await functions.VisitsAsync(Request(AlexEmail), 2030, Ct)).Status);
        var (status, body) = Read(await functions.VisitsAsync(Request(OwnerEmail), 2030, Ct));
        Assert.Equal(200, status);
        Assert.Equal("alex", body.GetProperty("coaches")[0].GetProperty("coachId").GetString());
        Assert.Equal(1, body.GetProperty("coaches")[0].GetProperty("visits").GetInt32());
        Assert.Equal("stranger@example.com", body.GetProperty("unlinked")[0].GetProperty("email").GetString());
        Assert.Equal(new DateTimeOffset(2030, 4, 1, 9, 0, 0, TimeSpan.Zero), body.GetProperty("unlinked")[0].GetProperty("lastSeen").GetDateTimeOffset());
    }
}
