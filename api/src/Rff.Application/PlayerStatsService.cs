namespace Rff.Application;

/// <summary>
/// Loads player stats from the AFL and keeps them, a round at a time: a whole season would take longer
/// than a request may. Whoever may enter a season's scores may load its stats.
/// </summary>
public sealed class PlayerStatsService(LeagueService league, IAflStats afl, IPlayerStats store, TimeProvider clock)
{
    /// <summary>The AFL's rounds, and how much of each is stored.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer.</exception>
    public async Task<IReadOnlyList<StatRound>> RoundsAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        await league.RequireScorerAsync(year, user, cancellationToken);
        var rounds = await afl.RoundsAsync(year, cancellationToken);
        var stored = (await store.RoundsAsync(year, cancellationToken)).ToDictionary(r => r.Round);
        return [.. rounds.Select(r => Merge(r, stored.GetValueOrDefault(r.Round)))];
    }

    /// <summary>Fetches a round's finished matches and replaces what's stored for it.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer, or a finished match has no stats yet. What's stored stays.</exception>
    public async Task<StatRound> LoadAsync(int year, int round, LeagueUser user, CancellationToken cancellationToken)
    {
        await league.RequireScorerAsync(year, user, cancellationToken);
        var fetched = await afl.RoundAsync(year, round, cancellationToken);
        if (fetched.Round.Finished == 0)
        {
            throw new CommandException($"{fetched.Round.Name} has no finished matches yet.");
        }

        var stored = new StoredStats(round, fetched.Round.Finished, clock.GetUtcNow());
        await store.SaveAsync(year, stored, fetched.Games, cancellationToken);
        return Merge(fetched.Round, stored);
    }

    private static StatRound Merge(AflRound round, StoredStats? stored) =>
        new(round.Round, round.Name, round.Matches, round.Finished, stored?.Matches ?? 0, stored?.FetchedAt);
}
