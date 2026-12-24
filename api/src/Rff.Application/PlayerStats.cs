using Rff.Domain.Players;

namespace Rff.Application;

/// <summary>A home and away round as the AFL has it: how many matches, and how many are over.</summary>
public sealed record AflRound(int Round, string Name, int Matches, int Finished);

/// <summary>A round's player stats, from its finished matches.</summary>
public sealed record AflRoundStats(AflRound Round, IReadOnlyList<PlayerGame> Games);

/// <summary>What's stored for a round: how many finished matches it had stats from, and when they were fetched.</summary>
public sealed record StoredStats(int Round, int Matches, DateTimeOffset FetchedAt);

/// <summary>An AFL round, and how much of it is stored.</summary>
/// <param name="Loaded">Matches whose player stats are stored.</param>
public sealed record StatRound(int Round, string Name, int Matches, int Finished, int Loaded, DateTimeOffset? FetchedAt = null);

/// <summary>Player stats from the AFL.</summary>
public interface IAflStats
{
    /// <exception cref="UpstreamException">The AFL didn't answer, or has no such season.</exception>
    Task<IReadOnlyList<AflRound>> RoundsAsync(int year, CancellationToken cancellationToken);

    /// <exception cref="UpstreamException">The AFL didn't answer, or a finished match has no stats yet.</exception>
    /// <exception cref="NotFoundException">The season has no such round.</exception>
    Task<AflRoundStats> RoundAsync(int year, int round, CancellationToken cancellationToken);
}

/// <summary>Where player stats are kept, by AFL season and round, apart from the league's seasons.</summary>
public interface IPlayerStats
{
    Task<IReadOnlyList<StoredStats>> RoundsAsync(int year, CancellationToken cancellationToken);

    Task<IReadOnlyList<PlayerGame>> GamesAsync(int year, int round, CancellationToken cancellationToken);

    /// <summary>A season's games, for one player or everyone.</summary>
    Task<IReadOnlyList<RoundGame>> SeasonGamesAsync(int year, int? aflId, CancellationToken cancellationToken);

    /// <summary>Replaces what's stored for the round: the AFL corrects stats after a match.</summary>
    /// <exception cref="ConflictException">Someone else is saving the same round.</exception>
    Task SaveAsync(int year, StoredStats stored, IReadOnlyList<PlayerGame> games, CancellationToken cancellationToken);
}

/// <summary>Keeps player stats in memory: for tests, and for running the API without a database.</summary>
public sealed class InMemoryPlayerStats : IPlayerStats
{
    private readonly Lock gate = new();
    private readonly Dictionary<(int Year, int Round), (StoredStats Stored, IReadOnlyList<PlayerGame> Games)> rounds = [];

    public Task<IReadOnlyList<StoredStats>> RoundsAsync(int year, CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult<IReadOnlyList<StoredStats>>([.. rounds.Where(r => r.Key.Year == year).Select(r => r.Value.Stored).OrderBy(r => r.Round)]);
        }
    }

    public Task<IReadOnlyList<PlayerGame>> GamesAsync(int year, int round, CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult(rounds.TryGetValue((year, round), out var found) ? found.Games : []);
        }
    }

    public Task<IReadOnlyList<RoundGame>> SeasonGamesAsync(int year, int? aflId, CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult<IReadOnlyList<RoundGame>>(
                [.. rounds.Where(r => r.Key.Year == year).SelectMany(r => r.Value.Games.Where(g => aflId is null || g.AflId == aflId).Select(g => new RoundGame(r.Key.Round, g)))]);
        }
    }

    public Task SaveAsync(int year, StoredStats stored, IReadOnlyList<PlayerGame> games, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stored);
        lock (gate)
        {
            rounds[(year, stored.Round)] = (stored, games);
        }

        return Task.CompletedTask;
    }
}
