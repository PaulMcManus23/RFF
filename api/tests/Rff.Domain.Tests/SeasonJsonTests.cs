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
