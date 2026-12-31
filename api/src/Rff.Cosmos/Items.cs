using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Rff.Domain.Draft;
using Rff.Domain.Players;

namespace Rff.Cosmos;

/// <summary>
/// What's in the container. Everything saved or read together shares a partition (<c>pk</c>), since a
/// transaction covers one partition: all the seasons are in one, so a rename can save them together.
/// </summary>
internal static class Pk
{
    public const string League = "league";
    public const string Jottings = "jottings";
    public const string Visitors = "visitors";

    public static string Stats(int year) => Id("stats", year);

    public static string Id(string kind, int year) => string.Create(CultureInfo.InvariantCulture, $"{kind}-{year}");
}

/// <summary>
/// A season's small parts. Every save of the season rewrites it, so its etag is the season's version.
/// Coaches' sign-in emails aren't here: they belong to the person (<see cref="PeopleItem"/>).
/// </summary>
internal sealed record SeasonItem(
    string Id,
    string Pk,
    string Type,
    int Year,
    SeasonStatus Status,
    IReadOnlyList<int> LockedRounds,
    SeasonSettings Settings,
    IReadOnlyList<Coach> Coaches,
    IReadOnlyList<HonourRollEntry> HonourRoll,
    IReadOnlyList<RecordScore> Records,
    DateTimeOffset UpdatedAt)
{
    public const string Kind = "season";

    /// <summary>AFL clubs with a bye, by AFL round. Null until they're fetched, and in seasons saved before there were any.</summary>
    public IReadOnlyDictionary<int, IReadOnlyList<string>>? AflByes { get; init; }

    /// <summary>True once the draft order is set. Null until then, and in seasons saved before this was kept.</summary>
    public bool? DraftOrderSet { get; init; }

    public static string IdOf(int year) => Cosmos.Pk.Id(Kind, year);

    public static SeasonItem Of(Season season, DateTimeOffset at) => new(
        IdOf(season.Year),
        Cosmos.Pk.League,
        Kind,
        season.Year,
        season.Status,
        season.LockedRounds,
        season.Settings,
        [.. season.Coaches.Select(c => c with { Email = null })],
        season.HonourRoll,
        season.Records,
        at)
    {
        AflByes = season.AflByes,
        DraftOrderSet = season.DraftOrderSet,
    };
}

/// <summary>A big part of a season, on its own so a save that doesn't change it doesn't rewrite it.</summary>
internal sealed record PartItem<T>(string Id, string Pk, T Value);

internal static class Parts
{
    public static string Rounds(int year) => Pk.Id("rounds", year);

    public static string Lists(int year) => Pk.Id("lists", year);

    public static string Players(int year) => Pk.Id("players", year);

    public static string Log(int year) => Pk.Id("log", year);

    public static PartItem<T> Of<T>(string id, T value) => new(id, Pk.League, value);
}

/// <summary>Everyone who has coached, and the sign-in they use in every season.</summary>
internal sealed record PeopleItem(string Id, string Pk, IReadOnlyList<Person> People)
{
    public const string OnlyId = "people";

    public static PeopleItem Of(IReadOnlyList<Person> people) => new(OnlyId, Cosmos.Pk.League, people);
}

internal sealed record Person(string Id, string Name, string? Email = null);

/// <summary>One coach's draft notes for one season, in the order they were added.</summary>
internal sealed record JottingsItem(string Id, string Pk, int Year, string CoachId, IReadOnlyList<Jotting> Jottings)
{
    public static string IdOf(int year, string coachId) => string.Create(CultureInfo.InvariantCulture, $"{year}-{coachId}");
}

/// <summary>A sign-in that has opened the app. Its id is a hash: an id can't hold every character an email can.</summary>
internal sealed record VisitorItem(string Id, string Pk, string Email, DateTimeOffset LastSeen, int Visits)
{
    public static string IdOf(string email) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(email.Trim().ToUpperInvariant())));
}

/// <summary>Which of a year's AFL rounds have stats. Its etag changes whenever any of them do.</summary>
internal sealed record StatsIndexItem(string Id, string Pk, IReadOnlyList<StoredStats> Rounds)
{
    public const string OnlyId = "index";
}

/// <summary>Every player's game in one AFL round.</summary>
internal sealed record StatRoundItem(string Id, string Pk, int Round, IReadOnlyList<PlayerGame> Games)
{
    public static string IdOf(int round) => Cosmos.Pk.Id("round", round);
}
