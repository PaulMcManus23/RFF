namespace Rff.Domain.Scoring;

/// <param name="Final">The round is locked: its scores are final, so the match is over even if a side scored 0.</param>
public sealed record MatchResult(Match Match, int HomeTotal, int AwayTotal, bool Final = false)
{
    /// <summary>
    /// Every team in it has a score, or its round is locked. Until the round is locked, a side with no
    /// scores yet makes the match incomplete.
    /// </summary>
    public bool Complete => Final || (HomeTotal > 0 && (Match.IsBye || AwayTotal > 0));

    public bool Draw => Complete && !Match.IsBye && HomeTotal == AwayTotal;

    public string? Winner => Decided ? (HomeTotal > AwayTotal ? Match.Home : Match.Away) : null;

    public string? Loser => Decided ? (HomeTotal > AwayTotal ? Match.Away : Match.Home) : null;

    private bool Decided => Complete && !Draw && !Match.IsBye;
}

/// <summary>A share of one round's score-of-the-week prize. Ties split it.</summary>
public sealed record SowShare(string Coach, int Score, decimal Share);

public static class Results
{
    public static MatchResult Of(Match match, TeamScoring scoring, bool final = false) => new(
        match,
        LineupScorers.Score(match.HomeLineup, scoring).Total,
        LineupScorers.Score(match.AwayLineup, scoring).Total,
        final);

    /// <summary>A match's result in <paramref name="season"/>: final once an admin locks its round.</summary>
    public static MatchResult Of(Season season, Match match) =>
        Of(match, season.Settings.TeamScoring, season.Rounds.Any(r => season.LockedRounds.Contains(r.Number) && r.Matches.Contains(match)));

    /// <summary>Whether an admin has locked <paramref name="round"/>, making its scores final.</summary>
    public static bool IsFinal(Season season, Round round) => season.LockedRounds.Contains(round.Number);

    /// <summary>Highest score of the round, from every team, a bye included. Ties share the prize.</summary>
    public static IReadOnlyList<SowShare> ScoreOfTheWeek(Round round, TeamScoring scoring, bool final = false)
    {
        var scores = round.Matches
            .Select(m => Of(m, scoring, final))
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
