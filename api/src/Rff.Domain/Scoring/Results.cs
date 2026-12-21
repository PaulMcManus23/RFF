namespace Rff.Domain.Scoring;

public sealed record MatchResult(Match Match, int HomeTotal, int AwayTotal)
{
    /// <summary>Both teams have a score. A side with no scores yet makes the match incomplete.</summary>
    public bool Complete => HomeTotal > 0 && AwayTotal > 0;

    public bool Draw => Complete && HomeTotal == AwayTotal;

    public string? Winner => Complete && !Draw ? (HomeTotal > AwayTotal ? Match.Home : Match.Away) : null;

    public string? Loser => Complete && !Draw ? (HomeTotal > AwayTotal ? Match.Away : Match.Home) : null;
}

/// <summary>A share of one round's score-of-the-week prize. Ties split it.</summary>
public sealed record SowShare(string Coach, int Score, decimal Share);

public static class Results
{
    public static MatchResult Of(Match match, TeamScoring scoring) => new(
        match,
        LineupScorers.Score(match.HomeLineup, scoring).Total,
        LineupScorers.Score(match.AwayLineup, scoring).Total);

    /// <summary>Highest score of the round, from every team. Ties share the prize.</summary>
    public static IReadOnlyList<SowShare> ScoreOfTheWeek(Round round, TeamScoring scoring)
    {
        var scores = round.Matches
            .Select(m => Of(m, scoring))
            .Where(r => r.Complete)
            .SelectMany(r => new[] { (Coach: r.Match.Home, Score: r.HomeTotal), (Coach: r.Match.Away, Score: r.AwayTotal) })
            .ToList();
        if (scores.Count == 0)
        {
            return [];
        }

        var top = scores.Max(s => s.Score);
        var winners = scores.Where(s => s.Score == top).ToList();
        return [.. winners.Select(w => new SowShare(w.Coach, w.Score, 1m / winners.Count))];
    }
}
