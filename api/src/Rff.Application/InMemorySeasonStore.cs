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

    public Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<SeasonHead>>([.. seasons.Values.Select(s => s.Season).OrderBy(s => s.Year).Select(s => s.Head)]);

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
        ArgumentNullException.ThrowIfNull(current);
        ArgumentNullException.ThrowIfNull(updated);
        var saved = new StoredSeason(updated, NextVersion());
        if (!seasons.TryUpdate(updated.Year, saved, current))
        {
            throw new ConflictException("Someone else changed this season. Reload and try again.");
        }

        ShareSignIns(current.Season, updated);
        return Task.FromResult(saved);
    }

    /// <summary>A sign-in is the person's, as in Cosmos DB: linking or resetting it in one season does so in all of them.</summary>
    private void ShareSignIns(Season before, Season updated)
    {
        foreach (var coach in updated.Coaches.Where(c => before.Coaches.Any(b => b.PersonId == c.PersonId && b.Email != c.Email)))
        {
            foreach (var other in seasons.Values.Where(s => s.Season.Year != updated.Year && s.Season.Coaches.Any(c => c.PersonId == coach.PersonId)))
            {
                var coaches = other.Season.Coaches.Select(c => c.PersonId == coach.PersonId ? c with { Email = coach.Email } : c);
                seasons[other.Season.Year] = other with { Season = other.Season with { Coaches = [.. coaches] } };
            }
        }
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
