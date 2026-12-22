namespace Rff.Domain.Scoring;

public sealed record MatchResult(Match Match, int HomeTotal, int AwayTotal)
{
    /// <summary>Every team in it has a score. A side with no scores yet makes the match incomplete.</summary>
    public bool Complete => HomeTotal > 0 && (Match.IsBye || AwayTotal > 0);

    public bool Draw => Complete && !Match.IsBye && HomeTotal == AwayTotal;

    public string? Winner => Decided ? (HomeTotal > AwayTotal ? Match.Home : Match.Away) : null;

    public string? Loser => Decided ? (HomeTotal > AwayTotal ? Match.Away : Match.Home) : null;

    private bool Decided => Complete && !Draw && !Match.IsBye;
}

/// <summary>A share of one round's score-of-the-week prize. Ties split it.</summary>
public sealed record SowShare(string Coach, int Score, decimal Share);

public static class Results
{
    public static MatchResult Of(Match match, TeamScoring scoring) => new(
        match,
        LineupScorers.Score(match.HomeLineup, scoring).Total,
        LineupScorers.Score(match.AwayLineup, scoring).Total);

    /// <summary>Highest score of the round, from every team, a bye included. Ties share the prize.</summary>
    public static IReadOnlyList<SowShare> ScoreOfTheWeek(Round round, TeamScoring scoring)
    {
        var scores = round.Matches
            .Select(m => Of(m, scoring))
            .Where(r => r.Complete)
            .SelectMany(r => r.Match.Coaches.Zip([r.HomeTotal, r.AwayTotal], (coach, score) => (Coach: coach, Score: score)))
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
