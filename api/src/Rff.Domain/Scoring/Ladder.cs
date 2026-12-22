namespace Rff.Domain.Scoring;

public enum FormResult { W, L, D, B }

public sealed record LadderRow(
    Coach Coach,
    int Played,
    int Won,
    int Lost,
    int Drawn,
    int Byes,
    int PointsFor,
    int PointsAgainst,
    int LadderPoints,
    decimal Average,
    decimal Sow,
    IReadOnlyList<FormResult> Form);

public static class Ladder
{
    /// <summary>
    /// Regular-season ladder: ladder points, then points for (rule 6.2). A bye counts as a game: it
    /// earns its own ladder points and the score goes to points for.
    /// </summary>
    public static IReadOnlyList<LadderRow> Of(Season season)
    {
        var tally = season.Coaches.ToDictionary(c => c.Id, c => new Tally(c));
        var scoring = season.Settings.TeamScoring;
        foreach (var round in season.RegularRounds)
        {
            foreach (var result in round.Matches.Select(m => Results.Of(m, scoring, Results.IsFinal(season, round))).Where(r => r.Complete))
            {
                if (result.Match.Away is not { } away)
                {
                    tally[result.Match.Home].AddBye(result.HomeTotal);
                    continue;
                }

                tally[result.Match.Home].Add(result.HomeTotal, result.AwayTotal);
                tally[away].Add(result.AwayTotal, result.HomeTotal);
            }

            foreach (var share in Results.ScoreOfTheWeek(round, scoring, Results.IsFinal(season, round)))
            {
                tally[share.Coach].Sow += share.Share;
            }
        }

        return [.. tally.Values
            .Select(t => t.Row(season.Settings))
            .OrderByDescending(r => r.LadderPoints)
            .ThenByDescending(r => r.PointsFor)];
    }

    private sealed class Tally(Coach coach)
    {
        private readonly List<FormResult> form = [];
        private int pointsFor;
        private int pointsAgainst;

        public decimal Sow { get; set; }

        public void Add(int scored, int conceded)
        {
            pointsFor += scored;
            pointsAgainst += conceded;
            form.Add(scored > conceded ? FormResult.W : scored < conceded ? FormResult.L : FormResult.D);
        }

        public void AddBye(int scored)
        {
            pointsFor += scored;
            form.Add(FormResult.B);
        }

        public LadderRow Row(SeasonSettings rules)
        {
            var won = form.Count(f => f == FormResult.W);
            var lost = form.Count(f => f == FormResult.L);
            var drawn = form.Count(f => f == FormResult.D);
            var byes = form.Count(f => f == FormResult.B);
            return new LadderRow(
                coach,
                form.Count,
                won,
                lost,
                drawn,
                byes,
                pointsFor,
                pointsAgainst,
                (won * rules.PointsWin) + (drawn * rules.PointsDraw) + (byes * rules.PointsBye),
                form.Count == 0 ? 0 : (decimal)pointsFor / form.Count,
                Sow,
                form);
        }
    }
}
