namespace Rff.Domain.Players;

/// <summary>A player's game in an AFL round.</summary>
public sealed record RoundGame(int Round, PlayerGame Game);

/// <summary>
/// How an AFL player has gone: totals over the games they played, and over their last few. The web app
/// turns them into points, by the season's own stat points.
/// </summary>
/// <param name="Recent">Their last <see cref="PlayerForm.RecentGames"/> games, or all of them if they've played fewer.</param>
/// <param name="Before">The year before, when it's stored and they played in it.</param>
public sealed record FormLine(int AflId, int Games, IReadOnlyDictionary<Stat, int> Total, int RecentGames, IReadOnlyDictionary<Stat, int> Recent, FormTotal? Before = null);

/// <summary>A player's games in a year, and their stats added up.</summary>
public sealed record FormTotal(int Games, IReadOnlyDictionary<Stat, int> Total);

/// <summary>Every AFL player's form in a season.</summary>
/// <param name="Year">The AFL season the stats are from.</param>
/// <param name="Rounds">How many of its rounds are stored: none when nothing has been loaded.</param>
public sealed record PlayerForm(int Year, int Rounds, IReadOnlyList<FormLine> Players)
{
    /// <summary>How many games count as recent.</summary>
    public const int RecentGames = 5;

    public static PlayerForm Of(int year, int rounds, IEnumerable<RoundGame> games, IEnumerable<RoundGame> yearBefore)
    {
        ArgumentNullException.ThrowIfNull(games);
        var before = yearBefore.GroupBy(g => g.Game.AflId).ToDictionary(g => g.Key, g => new FormTotal(g.Count(), Sum(g.Select(x => x.Game))));
        return new(year, rounds, [.. games.GroupBy(g => g.Game.AflId).OrderBy(g => g.Key).Select(g => LineOf(g, before.GetValueOrDefault(g.Key)))]);
    }

    private static FormLine LineOf(IGrouping<int, RoundGame> games, FormTotal? before)
    {
        var latest = games.OrderByDescending(g => g.Round).ThenByDescending(g => g.Game.MatchId, StringComparer.Ordinal).Select(g => g.Game).ToList();
        var recent = latest.Take(RecentGames).ToList();
        return new(games.Key, latest.Count, Sum(latest), recent.Count, Sum(recent), before);
    }

    /// <summary>Stats the player had none of are left out, to keep a download of the whole AFL small.</summary>
    private static Dictionary<Stat, int> Sum(IEnumerable<PlayerGame> games) =>
        games.SelectMany(g => g.Stats()).GroupBy(s => s.Key).Select(s => (Stat: s.Key, Sum: s.Sum(x => x.Value)))
            .Where(s => s.Sum != 0).ToDictionary(s => s.Stat, s => s.Sum);
}

/// <summary>A round of a player's season. One where they played twice comes up twice.</summary>
/// <param name="Stats">Null when they didn't play.</param>
public sealed record PlayerRound(int Round, IReadOnlyDictionary<Stat, int>? Stats = null);

/// <summary>A player's season, round by round, over the rounds stored.</summary>
public sealed record PlayerSeason(int Year, IReadOnlyList<PlayerRound> Rounds)
{
    public static PlayerSeason Of(int year, IEnumerable<int> rounds, IEnumerable<RoundGame> games)
    {
        var played = games.OrderBy(g => g.Game.MatchId, StringComparer.Ordinal).ToLookup(g => g.Round, g => g.Game.Stats());
        return new(year, [.. rounds.Order().SelectMany(r => played[r].DefaultIfEmpty().Select(stats => new PlayerRound(r, stats)))]);
    }
}
