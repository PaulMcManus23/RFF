using System.Text.Json.Serialization;

namespace Rff.Domain;

// The season model. Property names and enum spellings match the web app's JSON
// (apps/web/src/lib/rff/types.ts), so one season document means the same thing on both sides.

public enum Position
{
    [JsonStringEnumMemberName("F")] F,
    [JsonStringEnumMemberName("M")] M,
    [JsonStringEnumMemberName("T")] T,
    [JsonStringEnumMemberName("R")] R,
}

public enum SlotCode
{
    [JsonStringEnumMemberName("F")] F,
    [JsonStringEnumMemberName("M")] M,
    [JsonStringEnumMemberName("T")] T,
    [JsonStringEnumMemberName("R")] R,
    [JsonStringEnumMemberName("EF")] EF,
    [JsonStringEnumMemberName("EM")] EM,
    [JsonStringEnumMemberName("ET")] ET,
    [JsonStringEnumMemberName("ER")] ER,

    /// <summary>An emergency for any position (the 2020 rules had two).</summary>
    [JsonStringEnumMemberName("EA")] EA,
}

public static class SlotCodes
{
    public static bool IsEmergency(this SlotCode code) => code >= SlotCode.EF;

    /// <summary>The position a slot plays: an emergency forward plays forward. Null when it can cover any.</summary>
    public static Position? Position(this SlotCode code) => code == SlotCode.EA ? null : (Position)((int)code % 4);
}

/// <summary>A stat a player records in a game. Each season sets what one is worth at each position.</summary>
public enum Stat { Goals, Behinds, Disposals, Tackles, Hitouts, Marks }

/// <summary>How scores are entered for a season.</summary>
public enum ScoreEntry
{
    /// <summary>Each player's fantasy points, worked out elsewhere (seasons kept in a workbook).</summary>
    Points,

    /// <summary>Each player's stats; points come from the season's <see cref="SeasonSettings.StatPoints"/>.</summary>
    Stats,
}

/// <summary>How a named team scores each week.</summary>
public enum TeamScoring
{
    /// <summary>An emergency only comes in for a starter who didn't play.</summary>
    Emergencies,

    /// <summary>At each position the highest scores count, emergency included.</summary>
    BestOf,
}

public enum Stage { Regular, Finals1, Finals2, Prelim, Grand }

public enum SeasonStatus { Setup, Drafting, InSeason, Finals, Complete }

public enum FinalsFormat { Top4, Top5, Top6 }

/// <summary>How a drawn final is decided.</summary>
public enum DrawnFinal
{
    /// <summary>The side that finished higher on the ladder goes through.</summary>
    HigherSeed,

    /// <summary>The side with more regular-season points for goes through.</summary>
    PointsFor,
}

public enum AuditAction { ListChange, Lineup, Score, Ruling, Settings, Coaches, Players, RoundLock, Draft, Fixture }

public sealed record Slot(SlotCode Pos, string Player, string? Club, int? Points)
{
    /// <summary>Ruling: treat as not played even if a score is recorded.</summary>
    public bool? Dnp { get; init; }

    public string? Note { get; init; }

    /// <summary>The player's stats, when the season enters stats (points are worked out from them).</summary>
    public IReadOnlyDictionary<Stat, int>? Stats { get; init; }

    [JsonIgnore]
    public bool Played => Points is not null && Dnp != true;
}

/// <summary>
/// A game, or a bye when there is no away side: an odd number of coaches leaves one without an
/// opponent. Their team still scores, for points for and score of the week.
/// </summary>
public sealed record Match(string Home, string? Away, IReadOnlyList<Slot> HomeLineup, IReadOnlyList<Slot> AwayLineup)
{
    [JsonIgnore]
    public bool IsBye => Away is null;

    /// <summary>The coaches with a team in it: one for a bye.</summary>
    [JsonIgnore]
    public IEnumerable<string> Coaches => Away is null ? [Home] : [Home, Away];
}

public sealed record Round([property: JsonPropertyName("round")] int Number, Stage Stage, string Name, IReadOnlyList<Match> Matches)
{
    /// <summary>The AFL round it's played in. Null means the same number as the round.</summary>
    public int? AflRound { get; init; }

    /// <summary>When teams lock: the first bounce of the AFL round. Null means teams stay open until scores go in.</summary>
    public DateTimeOffset? LocksAt { get; init; }
}

/// <summary>
/// A coach's place in one season. Each season has its own coaches; <see cref="PersonId"/> is the
/// league member behind the coach and stays the same across seasons.
/// </summary>
public sealed record Coach(string Id, string PersonId, string Name, int DraftPosition, decimal Owed, bool Paid)
{
    public bool? IsAdmin { get; init; }

    /// <summary>Sign-in identity linked by an admin. Lives in the database only, never in git.</summary>
    public string? Email { get; init; }
}

public sealed record ListEntry(string Pick, string Player, string? Club, bool Change)
{
    /// <summary>Delisted: off the coach's list for good and not available to anyone else.</summary>
    public bool? Delisted { get; init; }

    /// <summary>For a change pick, the player it replaced (old workbooks don't say).</summary>
    public string? Replaces { get; init; }

    /// <summary>Round the change counts from.</summary>
    public int? FromRound { get; init; }
}

public sealed record PoolPlayer(string Player, string? Club = null)
{
    /// <summary>The AFL's id for the player, when known: the number in their afl.com.au profile's address.</summary>
    public int? AflId { get; init; }
}

public sealed record AuditEntry(DateTimeOffset At, string By, AuditAction Action, string Detail);

public sealed record SeasonSettings(
    decimal EntryFee,
    decimal SowAmount,
    IReadOnlyList<decimal> PrizeSplit,
    int PointsWin,
    int PointsDraw,
    int PointsBye,
    FinalsFormat FinalsFormat,
    DrawnFinal DrawnFinal,
    int DraftRounds,
    TeamScoring TeamScoring,
    int ChangesAllowed,
    IReadOnlyList<SlotCode> Slots)
{
    /// <summary>Points or stats. Seasons saved before stats existed read as points.</summary>
    public ScoreEntry ScoreEntry { get; init; } = ScoreEntry.Points;

    /// <summary>What each stat is worth at each position. A stat a position doesn't list scores nothing there.</summary>
    public IReadOnlyDictionary<Position, IReadOnlyDictionary<Stat, int>> StatPoints { get; init; } = Scoring.StatScoring.Standard;
}

public sealed record HonourRollEntry(int Year, string Winner, string? RunnerUp);

public sealed record RecordScore(string Round, int Year, string Coach, int Score);

/// <summary>A season's status and coaches: enough to say who someone is, without reading the rest.</summary>
public sealed record SeasonHead(int Year, SeasonStatus Status, IReadOnlyList<Coach> Coaches);

public sealed record Season(
    [property: JsonPropertyName("season")] int Year,
    SeasonStatus Status,
    IReadOnlyList<int> LockedRounds,
    SeasonSettings Settings,
    IReadOnlyList<Coach> Coaches,
    IReadOnlyList<Round> Rounds,
    IReadOnlyDictionary<string, IReadOnlyList<ListEntry>> Lists,
    IReadOnlyList<PoolPlayer> Players,
    IReadOnlyList<HonourRollEntry> HonourRoll,
    IReadOnlyList<RecordScore> Records,
    IReadOnlyList<AuditEntry> Audit)
{
    /// <summary>AFL clubs with a bye, by AFL round. Null until they're fetched from the AFL.</summary>
    public IReadOnlyDictionary<int, IReadOnlyList<string>>? AflByes { get; init; }

    /// <summary>
    /// True once an admin has set or drawn the draft order. Null until then: coaches' positions are
    /// only the order they were added in.
    /// </summary>
    public bool? DraftOrderSet { get; init; }

    [JsonIgnore]
    public SeasonHead Head => new(Year, Status, Coaches);

    public string CoachName(string id) => Coaches.FirstOrDefault(c => c.Id == id)?.Name ?? id;

    [JsonIgnore]
    public IEnumerable<Round> RegularRounds => Rounds.Where(r => r.Stage == Stage.Regular);
}
