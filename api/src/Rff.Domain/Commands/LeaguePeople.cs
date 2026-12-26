using System.Text.RegularExpressions;

namespace Rff.Domain.Commands;

/// <summary>
/// Someone who has coached in the league, as of the latest season they played: their name then,
/// and the coach id they had. A former coach who comes back rejoins as the same person.
/// </summary>
public sealed record LeaguePerson(string PersonId, string Name, string CoachId, int LastSeason);

/// <summary>
/// Who is who across seasons. Coach and person ids are made from names ("alex") but never change
/// when a coach is renamed, so a new coach's id must be checked against every id the league has used.
/// </summary>
public static partial class LeaguePeople
{
    /// <summary>Everyone who has coached in any of <paramref name="seasons"/>, by their latest season.</summary>
    public static IReadOnlyList<LeaguePerson> Of(IEnumerable<SeasonHead> seasons) =>
        [.. seasons
            .SelectMany(s => s.Coaches.Select(c => new LeaguePerson(c.PersonId, c.Name, c.Id, s.Year)))
            .GroupBy(p => p.PersonId)
            .Select(g => g.MaxBy(p => p.LastSeason)!)
            .OrderBy(p => p.Name, StringComparer.OrdinalIgnoreCase)];

    /// <summary>"Jo Smith" → "jo-smith". Only letters and digits survive, so the web app makes the same id.</summary>
    public static string IdFor(string name)
    {
        var id = NonAlphanumeric().Replace(name.Trim().ToLowerInvariant(), "-").Trim('-');
        return id.Length == 0 ? "coach" : id;
    }

    /// <summary>An id for <paramref name="name"/> that none of <paramref name="taken"/> has: "alex", else "alex-2", "alex-3"...</summary>
    public static string UniqueId(string name, IReadOnlySet<string> taken)
    {
        var id = IdFor(name);
        for (var n = 2; taken.Contains(id); n++)
        {
            id = $"{IdFor(name)}-{n}";
        }

        return id;
    }

    /// <summary>Every coach and person id a season or the league has used: none can go to someone new.</summary>
    public static HashSet<string> TakenIds(Season season, IReadOnlyList<LeaguePerson> people) =>
        [.. season.Coaches.SelectMany(c => new[] { c.Id, c.PersonId }), .. people.SelectMany(p => new[] { p.PersonId, p.CoachId })];

    /// <summary>A name is one person's: the honour roll and records keep names as text.</summary>
    /// <exception cref="CommandException">Someone else in the league already has the name.</exception>
    public static void RequireNewName(string name, IReadOnlyList<LeaguePerson> people)
    {
        if (people.FirstOrDefault(p => string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)) is { } person)
        {
            throw new CommandException($"{person.Name} has coached before ({person.LastSeason}): add them as a former coach, or use another name.");
        }
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlphanumeric();
}
