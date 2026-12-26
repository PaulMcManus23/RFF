using System.Collections.Concurrent;
using Microsoft.Azure.Cosmos;
using Rff.Domain.Players;

namespace Rff.Cosmos;

/// <summary>
/// Keeps player stats in Cosmos DB: an index of a year's rounds, and an item for each round's games.
/// A year is about 1.6 MB, so it's kept in memory until the index changes.
/// </summary>
public sealed class CosmosPlayerStats(Container league) : IPlayerStats, IDisposable
{
    private readonly ConcurrentDictionary<int, (string ETag, IReadOnlyList<RoundGame> Games)> years = new();
    private readonly SemaphoreSlim reading = new(1, 1);

    public async Task<IReadOnlyList<StoredStats>> RoundsAsync(int year, CancellationToken cancellationToken) =>
        await IndexAsync(year, cancellationToken) is { } index ? index.Item.Rounds : [];

    public async Task<IReadOnlyList<PlayerGame>> GamesAsync(int year, int round, CancellationToken cancellationToken) =>
        await league.FindAsync<StatRoundItem>(StatRoundItem.IdOf(round), Pk.Stats(year), cancellationToken) is { } found ? found.Item.Games : [];

    public async Task<IReadOnlyList<RoundGame>> SeasonGamesAsync(int year, int? aflId, CancellationToken cancellationToken)
    {
        var games = await YearAsync(year, cancellationToken);
        return aflId is null ? games : [.. games.Where(g => g.Game.AflId == aflId)];
    }

    public async Task SaveAsync(int year, StoredStats stored, IReadOnlyList<PlayerGame> games, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stored);
        IReadOnlyList<PlayerGame> sorted = [.. games.OrderBy(g => g.AflId).ThenBy(g => g.MatchId, StringComparer.Ordinal)];
        var pk = Pk.Stats(year);

        // Together, so the index never lists a round whose games aren't there, or says they're older than they are.
        await league.ChangeAsync<StatsIndexItem>(
            StatsIndexItem.OnlyId,
            pk,
            before => new(StatsIndexItem.OnlyId, pk, [.. (before?.Rounds ?? []).Where(r => r.Round != stored.Round).Append(stored).OrderBy(r => r.Round)]),
            cancellationToken,
            batch => batch.UpsertItem(new StatRoundItem(StatRoundItem.IdOf(stored.Round), pk, stored.Round, sorted), ContainerExtensions.Quiet));
    }

    public void Dispose() => reading.Dispose();

    private Task<(StatsIndexItem Item, string ETag)?> IndexAsync(int year, CancellationToken cancellationToken) =>
        league.FindAsync<StatsIndexItem>(StatsIndexItem.OnlyId, Pk.Stats(year), cancellationToken);

    private async Task<IReadOnlyList<RoundGame>> YearAsync(int year, CancellationToken cancellationToken)
    {
        if (await IndexAsync(year, cancellationToken) is not { } index)
        {
            return [];
        }

        if (years.TryGetValue(year, out var known) && known.ETag == index.ETag)
        {
            return known.Games;
        }

        // One at a time: everyone opens the draft page together, and only the first needs to read it.
        await reading.WaitAsync(cancellationToken);
        try
        {
            if (years.TryGetValue(year, out known) && known.ETag == index.ETag)
            {
                return known.Games;
            }

            var rounds = await league.QueryAsync<StatRoundItem>(Pk.Stats(year), "SELECT * FROM c WHERE IS_DEFINED(c.games)", cancellationToken);
            IReadOnlyList<RoundGame> games = [.. rounds.OrderBy(r => r.Round).SelectMany(r => r.Games.Select(g => new RoundGame(r.Round, g)))];
            years[year] = (index.ETag, games);
            return games;
        }
        finally
        {
            reading.Release();
        }
    }
}
