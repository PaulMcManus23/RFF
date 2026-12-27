namespace Rff.Application;

public static class SeasonLoading
{
    /// <summary>
    /// Stores an exported season. <paramref name="replace"/> saves it over one that's already there. An export
    /// from a workbook has no sign-ins, so a coach without one keeps the sign-in they have.
    /// </summary>
    /// <exception cref="ConflictException">The year already exists and <paramref name="replace"/> is false.</exception>
    public static async Task<StoredSeason> LoadAsync(this ISeasonStore store, Season season, bool replace, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(store);
        ArgumentNullException.ThrowIfNull(season);
        if (!replace || await store.GetAsync(season.Year, cancellationToken) is not { } current)
        {
            return await store.AddAsync(season, cancellationToken);
        }

        var emails = current.Season.Coaches.ToDictionary(c => c.PersonId, c => c.Email);
        var coaches = season.Coaches.Select(c => c with { Email = c.Email ?? emails.GetValueOrDefault(c.PersonId) });
        return await store.SaveAsync(current, season with { Coaches = [.. coaches] }, cancellationToken);
    }
}
