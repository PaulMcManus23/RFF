namespace Rff.Data.Rows;

// One table per part of a season, so league history can be queried with plain SQL
// (high scores, head-to-heads, premierships). Enums are stored as the web app spells them.

/// <summary>A league member across seasons. Email is their sign-in.</summary>
public sealed class PersonRow
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public string? Email { get; set; }
}

/// <summary>Someone who has opened the app, linked to a coach or not.</summary>
public sealed class VisitorRow
{
    public required string Email { get; set; }

    public DateTimeOffset LastSeen { get; set; }

    public int Visits { get; set; }
}

/// <summary>Where a coach plans to play a player. Private to the coach.</summary>
public sealed class PlannedPositionRow
{
    public int Id { get; set; }

    public int Year { get; set; }

    public required string CoachId { get; set; }

    public required string Player { get; set; }

    public required string Club { get; set; }

    public required string Position { get; set; }
}

/// <summary>What a coach has jotted on a player for the draft. Private to the coach.</summary>
public sealed class JottingRow
{
    public int Id { get; set; }

    public int Year { get; set; }

    public required string CoachId { get; set; }

    public required string Player { get; set; }

    public required string Club { get; set; }

    public string Note { get; set; } = "";

    /// <summary>Position codes with commas between ("F,M"): nothing looks them up.</summary>
    public string Positions { get; set; } = "";

    public bool Smokie { get; set; }

    public bool Wished { get; set; }

    /// <summary>Place in the wish list, lowest first. Not whole: a move only changes the player moved.</summary>
    public double Rank { get; set; }
}

public sealed class SeasonRow
{
    public int Year { get; set; }

    public required string Status { get; set; }

    /// <summary>The season's rules as JSON (they change shape more often than they're queried).</summary>
    public required string Settings { get; set; }

    /// <summary>Locked round numbers as a JSON array.</summary>
    public required string LockedRounds { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public byte[] RowVersion { get; set; } = [];
}

public sealed class CoachRow
{
    public int Year { get; set; }

    public required string Id { get; set; }

    public int Ordinal { get; set; }

    public required string PersonId { get; set; }

    public required string Name { get; set; }

    public int DraftPosition { get; set; }

    public decimal Owed { get; set; }

    public bool Paid { get; set; }

    public bool? IsAdmin { get; set; }
}

public sealed class PlayerRow
{
    public int Year { get; set; }

    public int Ordinal { get; set; }

    public required string Name { get; set; }

    public string? Club { get; set; }

    /// <summary>The AFL's id for the player, when known.</summary>
    public int? AflId { get; set; }
}

public sealed class ListEntryRow
{
    public int Year { get; set; }

    public required string CoachId { get; set; }

    public int Ordinal { get; set; }

    /// <summary>Position of this coach's list among the season's lists.</summary>
    public int ListOrdinal { get; set; }

    public required string Pick { get; set; }

    public required string Player { get; set; }

    public string? Club { get; set; }

    public bool Change { get; set; }

    public bool? Delisted { get; set; }

    public string? Replaces { get; set; }

    public int? FromRound { get; set; }
}

public sealed class RoundRow
{
    public int Year { get; set; }

    public int Number { get; set; }

    public int Ordinal { get; set; }

    public required string Stage { get; set; }

    public required string Name { get; set; }

    /// <summary>Null when it's the round's own number.</summary>
    public int? AflRound { get; set; }

    public DateTimeOffset? LocksAt { get; set; }
}

public sealed class MatchRow
{
    public int Year { get; set; }

    public int Round { get; set; }

    public int Ordinal { get; set; }

    public required string Home { get; set; }

    /// <summary>Null for a bye.</summary>
    public string? Away { get; set; }
}

public sealed class SlotRow
{
    public int Year { get; set; }

    public int Round { get; set; }

    public int Match { get; set; }

    public required string Side { get; set; }

    public int Ordinal { get; set; }

    /// <summary>Whose team this slot is in (also derivable from the match; kept for queries).</summary>
    public required string CoachId { get; set; }

    public required string Pos { get; set; }

    public required string Player { get; set; }

    public string? Club { get; set; }

    public int? Points { get; set; }

    // The player's stats, when the season enters stats (null: not entered). One column each, for queries.
    public int? Goals { get; set; }

    public int? Behinds { get; set; }

    public int? Disposals { get; set; }

    public int? Tackles { get; set; }

    public int? Hitouts { get; set; }

    public int? Marks { get; set; }

    public bool? Dnp { get; set; }

    public string? Note { get; set; }
}

public sealed class AuditRow
{
    public int Year { get; set; }

    /// <summary>1 for the season's first entry, counting up. The season lists newest first.</summary>
    public int Seq { get; set; }

    public DateTimeOffset At { get; set; }

    public required string By { get; set; }

    public required string Action { get; set; }

    public required string Detail { get; set; }
}

/// <summary>The honour roll as a season's workbook had it (each season keeps its own copy).</summary>
public sealed class HonourRow
{
    public int SeasonYear { get; set; }

    public int Ordinal { get; set; }

    public int Year { get; set; }

    public required string Winner { get; set; }

    public string? RunnerUp { get; set; }
}

public sealed class RecordRow
{
    public int SeasonYear { get; set; }

    public int Ordinal { get; set; }

    public required string Round { get; set; }

    public int Year { get; set; }

    public required string Coach { get; set; }

    public int Score { get; set; }
}

/// <summary>An AFL round whose player stats have been fetched. The year is the AFL's: it needs no league season.</summary>
public sealed class StatRoundRow
{
    public int Year { get; set; }

    public int Round { get; set; }

    /// <summary>Finished matches the stats came from.</summary>
    public int Matches { get; set; }

    public DateTimeOffset FetchedAt { get; set; }
}

/// <summary>What an AFL player did in a match.</summary>
public sealed class PlayerGameRow
{
    public int Year { get; set; }

    public int Round { get; set; }

    public int AflId { get; set; }

    public required string MatchId { get; set; }

    public required string Player { get; set; }

    public required string Club { get; set; }

    public int Goals { get; set; }

    public int Behinds { get; set; }

    public int Disposals { get; set; }

    public int Tackles { get; set; }

    public int Hitouts { get; set; }

    public int Marks { get; set; }
}
