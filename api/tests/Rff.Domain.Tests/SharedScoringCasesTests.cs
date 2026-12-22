using System.Text.Json;
using Rff.Domain.Scoring;
using Rff.Domain.Serialization;

namespace Rff.Domain.Tests;

/// <summary>
/// Team scoring cases shared with the web's compute.test.ts (apps/web/src/test-fixtures/scoring-cases.json),
/// so the two scorers can't drift apart.
/// </summary>
public class SharedScoringCasesTests
{
    private sealed record CaseSlot(SlotCode Pos, int? Points, bool? Dnp);

    private sealed record Case(string Name, TeamScoring TeamScoring, IReadOnlyList<CaseSlot> Lineup, int Total, IReadOnlyList<bool> Counts, IReadOnlyList<int[]> Replaced);

    private static readonly List<Case> All = Load();

    private static List<Case> Load()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "scoring-cases.json")));
        return doc.RootElement.GetProperty("cases").Deserialize<List<Case>>(SeasonJson.Options)!;
    }

    public static TheoryData<string> Names() => [.. All.Select(c => c.Name)];

    [Fact]
    public void The_cases_are_there() => Assert.True(All.Count >= 8);

    [Theory]
    [MemberData(nameof(Names))]
    public void Scores_like_the_web_app(string name)
    {
        var c = All.Single(x => x.Name == name);
        var slots = c.Lineup.Select((s, i) => new Slot(s.Pos, $"Player {i}", null, s.Points) { Dnp = s.Dnp }).ToList();

        var scored = LineupScorers.Score(slots, c.TeamScoring);

        Assert.Equal(c.Total, scored.Total);
        Assert.Equal(c.Counts, scored.Slots.Select(s => s.Counts));
        Assert.Equal(
            c.Replaced.Select(p => (p[0], p[1])),
            scored.Slots.Select((s, i) => (i, s.ReplacedBy)).Where(p => p.ReplacedBy is not null).Select(p => (p.i, p.ReplacedBy!.Value)));
    }
}
