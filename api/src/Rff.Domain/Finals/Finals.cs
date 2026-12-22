using Rff.Domain.Scoring;

namespace Rff.Domain.Finals;

public sealed record Pairing(string Home, string Away);

public sealed record Placings(string? First, string? Second, string? Third);

/// <summary>A finals series (strategy): who plays each finals week, and who finished where.</summary>
public interface IFinalsFormat
{
    /// <summary>The finals weeks in order.</summary>
    IReadOnlyList<Stage> Stages { get; }

    /// <summary>Who plays in <paramref name="stage"/>, from the ladder and earlier finals.</summary>
    /// <exception cref="CommandException">An earlier final has no result yet.</exception>
    IReadOnlyList<Pairing> Pairings(Season season, Stage stage);

    Placings Placings(Season season);
}

public static class FinalsFormats
{
    private static readonly Dictionary<FinalsFormat, IFinalsFormat> Formats = new()
    {
        [FinalsFormat.Top4] = new Top4PagePlayoff(),
        [FinalsFormat.Top5] = new Top5McIntyre(),
    };

    public static IFinalsFormat For(FinalsFormat format) =>
        Formats.TryGetValue(format, out var f) ? f : throw new CommandException($"The {format} finals format isn't available yet.");

    /// <summary>Who finished where; nobody yet in a format the app can't run (like the web's <c>placings</c>).</summary>
    public static Placings PlacingsOf(Season season) =>
        Formats.TryGetValue(season.Settings.FinalsFormat, out var f) ? f.Placings(season) : new Placings(null, null, null);

    /// <summary>Who won a final, applying the season's drawn-final rule.</summary>
    public static string? WinnerOf(Season season, Match match)
    {
        var result = Results.Of(match, season.Settings.TeamScoring);
        if (!result.Complete)
        {
            return null;
        }

        if (!result.Draw)
        {
            return result.Winner;
        }

        var ladder = Ladder.Of(season).ToList();
        var home = ladder.FindIndex(r => r.Coach.Id == match.Home);
        var away = ladder.FindIndex(r => r.Coach.Id == match.Away);
        if (season.Settings.DrawnFinal == DrawnFinal.PointsFor && ladder[home].PointsFor != ladder[away].PointsFor)
        {
            return ladder[home].PointsFor > ladder[away].PointsFor ? match.Home : match.Away;
        }

        return home < away ? match.Home : match.Away;
    }

    public static string? LoserOf(Season season, Match match) =>
        WinnerOf(season, match) is { } winner ? (winner == match.Home ? match.Away : match.Home) : null;
}

/// <summary>
/// Top 4 page playoff, as played in 2025 and 2026. Week 1: 1v2 and 3v4. Preliminary final:
/// loser of 1v2 against winner of 3v4. Grand final: winner of 1v2 against winner of the prelim.
/// </summary>
public sealed class Top4PagePlayoff : IFinalsFormat
{
    public IReadOnlyList<Stage> Stages { get; } = [Stage.Finals1, Stage.Prelim, Stage.Grand];

    public IReadOnlyList<Pairing> Pairings(Season season, Stage stage)
    {
        switch (stage)
        {
            case Stage.Finals1:
                var top = Ladder.Of(season).Take(4).Select(r => r.Coach.Id).ToList();
                if (top.Count < 4)
                {
                    throw new CommandException("A top 4 finals series needs at least four coaches.");
                }

                return [new(top[0], top[1]), new(top[2], top[3])];
            case Stage.Prelim:
                var week1 = Played(season, Stage.Finals1, 2);
                return [new(Decided(FinalsFormats.LoserOf(season, week1[0])), Decided(FinalsFormats.WinnerOf(season, week1[1])))];
            case Stage.Grand:
                var first = Played(season, Stage.Finals1, 2)[0];
                var prelim = Played(season, Stage.Prelim, 1)[0];
                return [new(Decided(FinalsFormats.WinnerOf(season, first)), Decided(FinalsFormats.WinnerOf(season, prelim)))];
            default:
                throw new CommandException($"{stage} isn't part of a top 4 finals series.");
        }
    }

    public Placings Placings(Season season)
    {
        var grand = Final(season, Stage.Grand);
        var prelim = Final(season, Stage.Prelim);
        return new Placings(
            grand is null ? null : FinalsFormats.WinnerOf(season, grand),
            grand is null ? null : FinalsFormats.LoserOf(season, grand),
            prelim is null ? null : FinalsFormats.LoserOf(season, prelim));
    }

    private static Match? Final(Season season, Stage stage) =>
        season.Rounds.FirstOrDefault(r => r.Stage == stage)?.Matches is [var first, ..] ? first : null;

    private static IReadOnlyList<Match> Played(Season season, Stage stage, int matches)
    {
        var round = season.Rounds.FirstOrDefault(r => r.Stage == stage);
        return round is null || round.Matches.Count < matches
            ? throw new CommandException($"{stage} hasn't been played yet.")
            : round.Matches;
    }

    private static string Decided(string? coach) => coach ?? throw new CommandException("An earlier final has no result yet.");
}

/// <summary>
/// Top 5 (McIntyre final five), as played in 2024. Week 1: 2v3 and 4v5, 1st has the week off.
/// Week 2: 1st against the winner of 2v3 (winner straight to the grand final), and the loser of
/// 2v3 against the winner of 4v5. Preliminary final: loser of 1st's game against the winner of
/// the other. Grand final: winner of 1st's game against the prelim winner.
/// </summary>
public sealed class Top5McIntyre : IFinalsFormat
{
    public IReadOnlyList<Stage> Stages { get; } = [Stage.Finals1, Stage.Finals2, Stage.Prelim, Stage.Grand];

    public IReadOnlyList<Pairing> Pairings(Season season, Stage stage)
    {
        switch (stage)
        {
            case Stage.Finals1:
                var top = Top(season);
                return [new(top[1], top[2]), new(top[3], top[4])];
            case Stage.Finals2:
                var week1 = Played(season, Stage.Finals1, 2);
                return
                [
                    new(Top(season)[0], Decided(FinalsFormats.WinnerOf(season, week1[0]))),
                    new(Decided(FinalsFormats.LoserOf(season, week1[0])), Decided(FinalsFormats.WinnerOf(season, week1[1]))),
                ];
            case Stage.Prelim:
                var week2 = Played(season, Stage.Finals2, 2);
                return [new(Decided(FinalsFormats.LoserOf(season, week2[0])), Decided(FinalsFormats.WinnerOf(season, week2[1])))];
            case Stage.Grand:
                var first = Played(season, Stage.Finals2, 2)[0];
                var prelim = Played(season, Stage.Prelim, 1)[0];
                return [new(Decided(FinalsFormats.WinnerOf(season, first)), Decided(FinalsFormats.WinnerOf(season, prelim)))];
            default:
                throw new CommandException($"{stage} isn't part of a top 5 finals series.");
        }
    }

    /// <summary>The grand final decides 1st and 2nd; the prelim loser is 3rd.</summary>
    public Placings Placings(Season season) => new Top4PagePlayoff().Placings(season);

    private static List<string> Top(Season season)
    {
        var top = Ladder.Of(season).Take(5).Select(r => r.Coach.Id).ToList();
        return top.Count < 5 ? throw new CommandException("A top 5 finals series needs at least five coaches.") : top;
    }

    private static IReadOnlyList<Match> Played(Season season, Stage stage, int matches)
    {
        var round = season.Rounds.FirstOrDefault(r => r.Stage == stage);
        return round is null || round.Matches.Count < matches
            ? throw new CommandException($"{stage} hasn't been played yet.")
            : round.Matches;
    }

    private static string Decided(string? coach) => coach ?? throw new CommandException("An earlier final has no result yet.");
}
