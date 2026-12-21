namespace Rff.Domain.Scoring;

public enum FormResult { W, L, D }

public sealed record LadderRow(
    Coach Coach,
    int Played,
    int Won,
    int Lost,
    int Drawn,
    int PointsFor,
    int PointsAgainst,
    int LadderPoints,
    decimal Average,
    decimal Sow,
    IReadOnlyList<FormResult> Form);

public static class Ladder
{
    /// <summary>Regular-season ladder: ladder points, then points for (rule 6.2).</summary>
    public static IReadOnlyList<LadderRow> Of(Season season)
    {
        var tally = season.Coaches.ToDictionary(c => c.Id, c => new Tally(c));
        var scoring = season.Settings.TeamScoring;
        foreach (var round in season.RegularRounds)
        {
            foreach (var result in round.Matches.Select(m => Results.Of(m, scoring)).Where(r => r.Complete))
            {
                tally[result.Match.Home].Add(result.HomeTotal, result.AwayTotal);
                tally[result.Match.Away].Add(result.AwayTotal, result.HomeTotal);
            }

            foreach (var share in Results.ScoreOfTheWeek(round, scoring))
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

        public LadderRow Row(SeasonSettings rules)
        {
            var won = form.Count(f => f == FormResult.W);
            var lost = form.Count(f => f == FormResult.L);
            var drawn = form.Count(f => f == FormResult.D);
            return new LadderRow(
                coach,
                form.Count,
                won,
                lost,
                drawn,
                pointsFor,
                pointsAgainst,
                (won * rules.PointsWin) + (drawn * rules.PointsDraw),
                form.Count == 0 ? 0 : (decimal)pointsFor / form.Count,
                Sow,
                form);
        }
    }
}
