using System.Collections.Concurrent;
using System.Globalization;

namespace Rff.Application;

/// <summary>Keeps seasons in memory: for tests, and for running the API without a database.</summary>
public sealed class InMemorySeasonStore : ISeasonStore
{
    private readonly ConcurrentDictionary<int, StoredSeason> seasons = new();
    private readonly Lock saving = new();
    private int version;

    public InMemorySeasonStore(IEnumerable<Season>? seed = null)
    {
        foreach (var season in seed ?? [])
        {
            seasons[season.Year] = new StoredSeason(season, NextVersion());
        }
    }

    public Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<int>>([.. seasons.Keys.Order()]);

    public Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken) =>
        Task.FromResult(seasons.GetValueOrDefault(year));

    public Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken)
    {
        var stored = new StoredSeason(season, NextVersion());
        return seasons.TryAdd(season.Year, stored)
            ? Task.FromResult(stored)
            : throw new ConflictException($"There's already a {season.Year} season.");
    }

    public Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken)
    {
        var saved = new StoredSeason(updated, NextVersion());
        return seasons.TryUpdate(updated.Year, saved, current)
            ? Task.FromResult(saved)
            : throw new ConflictException("Someone else changed this season. Reload and try again.");
    }

    public Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        lock (saving)
        {
            if (changes.Any(c => seasons.GetValueOrDefault(c.Updated.Year) != c.Current))
            {
                throw new ConflictException("Someone else changed this season. Reload and try again.");
            }

            IReadOnlyList<StoredSeason> saved = [.. changes.Select(c => seasons[c.Updated.Year] = new StoredSeason(c.Updated, NextVersion()))];
            return Task.FromResult(saved);
        }
    }

    public Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken) =>
        Task.FromResult(seasons.Values.Any(s => s.Season.Coaches.Any(c => LeagueAccess.SameEmail(c.Email, email))));

    private string NextVersion() => Interlocked.Increment(ref version).ToString(CultureInfo.InvariantCulture);
}
