namespace Rff.Domain.Players;

/// <summary>
/// What an AFL player did in one match, whether or not a coach named them. It belongs to the AFL's
/// season, not the league's: it says nothing about teams or points.
/// </summary>
/// <param name="MatchId">The AFL's id for the match. A club can play twice in a round: Gold Coast and Essendon did in 2025's round 24.</param>
/// <param name="AflId">The AFL's id for the player, as <see cref="PoolPlayer.AflId"/>.</param>
/// <param name="Player">The AFL's spelling, which may not be the league's: match on the id.</param>
/// <param name="Club">The club they played for that round.</param>
public sealed record PlayerGame(string MatchId, int AflId, string Player, string Club, int Goals, int Behinds, int Disposals, int Tackles, int Hitouts, int Marks)
{
    /// <summary>The stats as a slot keeps them.</summary>
    public IReadOnlyDictionary<Stat, int> Stats() => new Dictionary<Stat, int>
    {
        [Stat.Goals] = Goals,
        [Stat.Behinds] = Behinds,
        [Stat.Disposals] = Disposals,
        [Stat.Tackles] = Tackles,
        [Stat.Hitouts] = Hitouts,
        [Stat.Marks] = Marks,
    };
}
