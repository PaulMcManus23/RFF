using System.Text.Json;
using Rff.Domain.Draft;
using Rff.Domain.Players;
using Rff.Domain.Serialization;

namespace Rff.Application;

/// <summary>
/// Everything the league keeps, for a backup file or a move to another store. Everything is in a set
/// order, so two copies of the same league are the same text (<see cref="Write"/>).
/// It has names, emails and private notes: never keep one in the repo.
/// </summary>
public sealed record LeagueBackup(
    IReadOnlyList<Season> Seasons,
    IReadOnlyList<PersonBackup> People,
    IReadOnlyList<JottingsBackup> Jottings,
    IReadOnlyList<VisitorBackup> Visitors,
    IReadOnlyList<StatsBackup> Stats)
{
    public static LeagueBackup Read(string json) => JsonSerializer.Deserialize<LeagueBackup>(json, SeasonJson.Options) ?? throw new JsonException("The backup is empty.");

    public string Write() => Text(this with
    {
        Seasons = [.. Seasons.OrderBy(s => s.Year).Select(s => s with { Lists = new SortedDictionary<string, IReadOnlyList<ListEntry>>(s.Lists.ToDictionary(), StringComparer.Ordinal) })],
        People = [.. People.OrderBy(p => p.Id, StringComparer.Ordinal)],
        Jottings = [.. Jottings.Where(j => j.Jottings.Count > 0).OrderBy(j => j.Year).ThenBy(j => j.CoachId, StringComparer.Ordinal)],
        Visitors = [.. Visitors.OrderBy(v => v.Email, StringComparer.Ordinal)],
        Stats = [.. Stats.OrderBy(s => s.Year).ThenBy(s => s.Round.Round)
            .Select(s => s with { Games = [.. s.Games.OrderBy(g => g.AflId).ThenBy(g => g.MatchId, StringComparer.Ordinal)] })],
    });

    /// <summary>What differs between two copies, by part, without saying what's in them. Empty when they're the same.</summary>
    public IReadOnlyList<string> DifferencesFrom(LeagueBackup other)
    {
        ArgumentNullException.ThrowIfNull(other);
        var (mine, theirs) = (Read(Write()), Read(other.Write()));
        return
        [
            .. Compare(mine.Seasons, theirs.Seasons, s => $"season {s.Year}"),
            .. Compare(mine.People, theirs.People, _ => "people"),
            .. Compare(mine.Jottings, theirs.Jottings, j => $"{j.Year} draft notes"),
            .. Compare(mine.Visitors, theirs.Visitors, _ => "visits"),
            .. Compare(mine.Stats, theirs.Stats, s => $"{s.Year} round {s.Round.Round} stats"),
        ];
    }

    private static IEnumerable<string> Compare<T>(IReadOnlyList<T> mine, IReadOnlyList<T> theirs, Func<T, string> name)
    {
        var (a, b) = (mine.ToLookup(Text), theirs.ToLookup(Text));
        return mine.Where(m => !b.Contains(Text(m))).Concat(theirs.Where(t => !a.Contains(Text(t)))).Select(name).Distinct();
    }

    private static string Text<T>(T part) => JsonSerializer.Serialize(part, SeasonJson.Options);
}

/// <summary>Someone who has coached, and their sign-in: kept even if they're in no season now.</summary>
public sealed record PersonBackup(string Id, string Name, string? Email = null);

/// <summary>One coach's draft notes in a season, in the order they were added.</summary>
public sealed record JottingsBackup(int Year, string CoachId, IReadOnlyList<Jotting> Jottings);

public sealed record VisitorBackup(string Email, DateTimeOffset LastSeen, int Visits);

public sealed record StatsBackup(int Year, StoredStats Round, IReadOnlyList<PlayerGame> Games);

/// <summary>Copies a whole store out and in: for backups, and for moving between stores either way.</summary>
public interface ILeagueBackups
{
    Task<LeagueBackup> ReadAsync(CancellationToken cancellationToken);

    /// <summary>Puts a copy in a store that has nothing in it.</summary>
    /// <exception cref="ConflictException">The store has something in it.</exception>
    Task RestoreAsync(LeagueBackup backup, CancellationToken cancellationToken);

    /// <summary>Deletes everything the store has, so a newer copy can go in.</summary>
    Task EmptyAsync(CancellationToken cancellationToken);
}
