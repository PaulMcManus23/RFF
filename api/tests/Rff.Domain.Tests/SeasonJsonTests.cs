using Rff.Domain.Fixtures;
using Rff.Domain.Commands;
using Rff.Domain.Serialization;

namespace Rff.Domain.Tests;

public class SeasonJsonTests
{
    [Fact]
    public void Writes_the_web_app_spellings()
    {
        var json = SeasonJson.Write(TestSeason.Build());
        Assert.Contains("\"season\":2030", json, StringComparison.Ordinal);
        Assert.Contains("\"status\":\"in-season\"", json, StringComparison.Ordinal);
        Assert.Contains("\"teamScoring\":\"best-of\"", json, StringComparison.Ordinal);
        Assert.Contains("\"drawnFinal\":\"higher-seed\"", json, StringComparison.Ordinal);
        Assert.Contains("\"finalsFormat\":\"top4\"", json, StringComparison.Ordinal);
        Assert.Contains("\"pos\":\"EF\"", json, StringComparison.Ordinal);
        Assert.Contains("\"pos\":\"F\"", json, StringComparison.Ordinal);
        Assert.Contains("\"slots\":[\"F\",\"F\",\"F\",\"M\",\"M\",\"M\",\"T\",\"R\",\"EF\",\"EM\",\"ET\",\"ER\"]", json, StringComparison.Ordinal);
        Assert.Contains("\"round\":1,\"stage\":\"regular\"", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"dnp\"", json, StringComparison.Ordinal);
    }

    [Fact]
    public void Round_trips_a_season()
    {
        var season = SeasonCommandRunner.Run(TestSeason.Build(), new SetRoundLock(2, true), "Alex", DateTimeOffset.UnixEpoch);
        var back = SeasonJson.Read(SeasonJson.Write(season));
        Assert.Equal(SeasonJson.Write(season), SeasonJson.Write(back));
        Assert.Equal(AuditAction.RoundLock, back.Audit[0].Action);
        Assert.Contains("\"action\":\"round-lock\"", SeasonJson.Write(season), StringComparison.Ordinal);
    }

    [Fact]
    public void A_scheduled_final_reads_as_the_web_app_writes_it()
    {
        var season = SeasonCommandRunner.Run(TestSeason.Build(), new ScheduleFinals(), "Alex", DateTimeOffset.UnixEpoch);
        var json = SeasonJson.Write(season);
        Assert.Contains("\"action\":\"fixture\"", json, StringComparison.Ordinal);
        Assert.Contains("\"stage\":\"finals1\"", json, StringComparison.Ordinal);
        Assert.Contains("\"status\":\"finals\"", json, StringComparison.Ordinal);
        Assert.Equal(json, SeasonJson.Write(SeasonJson.Read(json)));
    }

    [Fact]
    public void A_rounds_lockout_reads_as_the_web_app_writes_it()
    {
        // The web app writes toISOString(): UTC with a Z, and leaves aflRound out when it's the round's number.
        var season = SeasonJson.Read(SeasonJson.Write(TestSeason.Build())
            .Replace("\"round\":2,\"stage\":\"regular\",\"name\":\"Round 2\",", "\"round\":2,\"stage\":\"regular\",\"name\":\"Round 2\",\"aflRound\":3,\"locksAt\":\"2030-03-21T08:40:00.000Z\",", StringComparison.Ordinal));
        Assert.Equal(new DateTimeOffset(2030, 3, 21, 8, 40, 0, TimeSpan.Zero), season.Rounds[1].LocksAt);
        Assert.Equal(3, season.Rounds[1].AflRound);
        var json = SeasonJson.Write(season);
        Assert.Contains("\"locksAt\":\"2030-03-21T08:40:00+00:00\"", json, StringComparison.Ordinal);
        Assert.Contains("\"aflRound\":3", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"aflRound\":null", json, StringComparison.Ordinal);
    }

    [Fact]
    public void AFL_byes_read_as_the_web_app_writes_them_and_are_left_out_until_known()
    {
        var season = TestSeason.Build();
        Assert.DoesNotContain("aflByes", SeasonJson.Write(season), StringComparison.Ordinal);

        var json = SeasonJson.Write(season with { AflByes = new Dictionary<int, IReadOnlyList<string>> { [0] = ["GEE"], [11] = ["ADE", "BRI"] } });
        Assert.Contains("\"aflByes\":{\"0\":[\"GEE\"],\"11\":[\"ADE\",\"BRI\"]}", json, StringComparison.Ordinal);
        Assert.Equal(["ADE", "BRI"], SeasonJson.Read(json).AflByes![11]);
    }

    [Fact]
    public void A_set_draft_order_reads_as_the_web_app_writes_it_and_is_left_out_until_then()
    {
        var season = TestSeason.Build();
        Assert.DoesNotContain("draftOrderSet", SeasonJson.Write(season), StringComparison.Ordinal);

        var json = SeasonJson.Write(season with { DraftOrderSet = true });
        Assert.Contains("\"draftOrderSet\":true", json, StringComparison.Ordinal);
        Assert.True(SeasonJson.Read(json).DraftOrderSet);
    }

    [Fact]
    public void Score_edits_tell_a_cleared_score_from_a_missing_one()
    {
        var edits = System.Text.Json.JsonSerializer.Deserialize<ScoreEdit[]>(
            """[{"match":0,"side":"home","slot":1,"points":null},{"match":0,"side":"away","slot":2,"dnp":true}]""",
            SeasonJson.Options)!;
        Assert.True(edits[0].HasPoints);
        Assert.False(edits[1].HasPoints);
        Assert.Equal(MatchSide.Away, edits[1].Side);
    }
}
