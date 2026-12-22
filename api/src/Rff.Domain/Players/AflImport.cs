using System.Text.RegularExpressions;
using Rff.Domain.Lists;

namespace Rff.Domain.Players;

public sealed record ImportError(int Line, string Text, string Reason);

public sealed record ParseResult(IReadOnlyList<PoolPlayer> Rows, IReadOnlyList<ImportError> Errors);

public sealed record MovedPlayer(string Player, string? From, string To);

public sealed record RemovedPlayer(string Player, string? Club, bool OnList);

/// <param name="Moved">Same player, new club (traded). List spots keep the player.</param>
/// <param name="Removed">In the pool but not in the import. Players on a coach's list stay and are flagged.</param>
public sealed record ImportDiff(IReadOnlyList<PoolPlayer> Added, IReadOnlyList<MovedPlayer> Moved, IReadOnlyList<RemovedPlayer> Removed, int Unchanged);

/// <summary>
/// AFL club lists for a season: parse what an admin pastes (or what Claude posts to the API), then
/// diff it against the season's pool before anything is applied.
/// </summary>
public static partial class AflImport
{
    public static IReadOnlyDictionary<string, string> Clubs { get; } = new Dictionary<string, string>
    {
        ["ADE"] = "Adelaide",
        ["BRI"] = "Brisbane",
        ["CAR"] = "Carlton",
        ["COL"] = "Collingwood",
        ["ESS"] = "Essendon",
        ["FRE"] = "Fremantle",
        ["GEE"] = "Geelong",
        ["GCS"] = "Gold Coast",
        ["GWS"] = "GWS Giants",
        ["HAW"] = "Hawthorn",
        ["MEL"] = "Melbourne",
        ["NTH"] = "North Melbourne",
        ["PTA"] = "Port Adelaide",
        ["RIC"] = "Richmond",
        ["STK"] = "St Kilda",
        ["SYD"] = "Sydney",
        ["WCE"] = "West Coast",
        ["WBD"] = "Western Bulldogs",
    };

    // Common spellings people paste (and the old workbooks use), mapped to the league's codes.
    private static readonly Dictionary<string, string> Aliases = new()
    {
        ["ADELAIDE"] = "ADE",
        ["CROWS"] = "ADE",
        ["BRISBANE"] = "BRI",
        ["BRISBANE LIONS"] = "BRI",
        ["LIONS"] = "BRI",
        ["BL"] = "BRI",
        ["CARLTON"] = "CAR",
        ["COLLINGWOOD"] = "COL",
        ["ESSENDON"] = "ESS",
        ["FREMANTLE"] = "FRE",
        ["GEELONG"] = "GEE",
        ["GOLD COAST"] = "GCS",
        ["GCFC"] = "GCS",
        ["SUNS"] = "GCS",
        ["GC"] = "GCS",
        ["GIANTS"] = "GWS",
        ["GWS GIANTS"] = "GWS",
        ["GREATER WESTERN SYDNEY"] = "GWS",
        ["HAWTHORN"] = "HAW",
        ["MELBOURNE"] = "MEL",
        ["NORTH MELBOURNE"] = "NTH",
        ["NORTH"] = "NTH",
        ["NM"] = "NTH",
        ["KANGAROOS"] = "NTH",
        ["PORT ADELAIDE"] = "PTA",
        ["PORT"] = "PTA",
        ["PA"] = "PTA",
        ["RICHMOND"] = "RIC",
        ["ST KILDA"] = "STK",
        ["STKILDA"] = "STK",
        ["SYDNEY"] = "SYD",
        ["SWANS"] = "SYD",
        ["WEST COAST"] = "WCE",
        ["EAGLES"] = "WCE",
        ["WESTERN BULLDOGS"] = "WBD",
        ["BULLDOGS"] = "WBD",
        ["WB"] = "WBD",
        ["FOOTSCRAY"] = "WBD",

        // Nicknames (the 2021 workbook)
        ["BLUES"] = "CAR",
        ["MAGPIES"] = "COL",
        ["PIES"] = "COL",
        ["BOMBERS"] = "ESS",
        ["DOCKERS"] = "FRE",
        ["CATS"] = "GEE",
        ["HAWKS"] = "HAW",
        ["DEES"] = "MEL",
        ["DEMONS"] = "MEL",
        ["KANGAS"] = "NTH",
        ["POWER"] = "PTA",
        ["TIGERS"] = "RIC",
        ["SAINTS"] = "STK",
        // Short names (the 2024 workbook).
        ["ADEL"] = "ADE",
        ["BRIS"] = "BRI",
        ["CARL"] = "CAR",
        ["COLL"] = "COL",
        ["FREO"] = "FRE",
        ["GEEL"] = "GEE",
        ["MELB"] = "MEL",
        ["RICH"] = "RIC",
    };

    public static string? ClubCode(string raw)
    {
        var s = raw.Trim().ToUpperInvariant().Replace(".", "", StringComparison.Ordinal);
        return Clubs.ContainsKey(s) ? s : Aliases.GetValueOrDefault(s);
    }

    /// <summary>
    /// One player per line: <c>Name, CLUB</c>, <c>Name (CLUB)</c> (the old workbook style), tab-separated,
    /// or CSV with a <c>player,club</c> header. Clubs may be codes or names.
    /// </summary>
    public static ParseResult Parse(string text)
    {
        var rows = new List<PoolPlayer>();
        var errors = new List<ImportError>();
        var seen = new HashSet<string>();
        var lines = text.ReplaceLineEndings("\n").Split('\n');
        for (var i = 0; i < lines.Length; i++)
        {
            var line = lines[i].Trim();
            if (line.Length == 0 || Header().IsMatch(line))
            {
                continue;
            }

            var (name, club) = Split(line);
            if (name is null || club is null)
            {
                errors.Add(new(i + 1, line, "Expected \"Name, CLUB\""));
                continue;
            }

            if (ClubCode(club) is not { } code)
            {
                errors.Add(new(i + 1, line, $"Unknown club \"{club}\""));
                continue;
            }

            var player = Spaces().Replace(name, " ").Trim();
            if (!seen.Add(ImportKey(player, code)))
            {
                errors.Add(new(i + 1, line, "Listed twice"));
                continue;
            }

            rows.Add(new(player, code));
        }

        return new(rows, errors);
    }

    /// <summary>
    /// Matches each row to the pool on name and club, ignoring case: two players can share a name at
    /// different clubs. A row with no such match is a trade when its name is left unmatched exactly once in
    /// the pool and once in the import; otherwise it's new. AFL lists share no ids with old data.
    /// </summary>
    public static ImportDiff Diff(Season season, IReadOnlyList<PoolPlayer> rows)
    {
        var rowKeys = rows.Select(r => ImportKey(r.Player, r.Club)).ToHashSet();
        var poolKeys = season.Players.Select(p => ImportKey(p.Player, p.Club)).ToHashSet();
        var unmatchedPool = season.Players.Where(p => !rowKeys.Contains(ImportKey(p.Player, p.Club))).ToList();
        var unmatchedRows = rows.Where(r => !poolKeys.Contains(ImportKey(r.Player, r.Club))).ToList();
        var poolNames = unmatchedPool.CountBy(p => p.Player, StringComparer.OrdinalIgnoreCase).ToDictionary(StringComparer.OrdinalIgnoreCase);
        var rowNames = unmatchedRows.CountBy(r => r.Player, StringComparer.OrdinalIgnoreCase).ToDictionary(StringComparer.OrdinalIgnoreCase);
        bool IsTrade(string player) => poolNames.GetValueOrDefault(player) == 1 && rowNames.GetValueOrDefault(player) == 1;

        var taken = ListRules.TakenPlayers(season);
        var added = new List<PoolPlayer>();
        var moved = new List<MovedPlayer>();
        foreach (var row in unmatchedRows)
        {
            var current = IsTrade(row.Player)
                ? unmatchedPool.First(p => string.Equals(p.Player, row.Player, StringComparison.OrdinalIgnoreCase))
                : null;
            if (current is null)
            {
                added.Add(row);
            }
            else
            {
                moved.Add(new(current.Player, current.Club, row.Club!));
            }
        }

        var removed = unmatchedPool
            .Where(p => !IsTrade(p.Player))
            .Select(p => new RemovedPlayer(p.Player, p.Club, taken.ContainsKey(ListRules.PlayerKey(p.Player, p.Club))))
            .ToList();
        return new(added, moved, removed, rows.Count - unmatchedRows.Count);
    }

    /// <summary>A player's name (ignoring case) and club: the import's key.</summary>
    internal static string ImportKey(string player, string? club) => $"{player.ToLowerInvariant()}|{club}";

    private static (string? Name, string? Club) Split(string line)
    {
        var paren = Parenthesised().Match(line);
        if (paren.Success)
        {
            return (paren.Groups[1].Value, paren.Groups[2].Value);
        }

        var parts = line.Split(['\t', ',']).Select(p => p.Trim().Trim('"')).ToArray();
        return parts.Length >= 2 ? (parts[0], parts[1]) : (null, null);
    }

    [GeneratedRegex(@"^player\s*[,\t]\s*club", RegexOptions.IgnoreCase)]
    private static partial Regex Header();

    [GeneratedRegex(@"^(.+?)\s*\(([^)]+)\)\s*$")]
    private static partial Regex Parenthesised();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}

/// <summary>Replaces the season's AFL pool. Listed players missing from the import are kept.</summary>
public sealed record ImportPlayers(IReadOnlyList<PoolPlayer> Rows) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var diff = AflImport.Diff(season, Rows);
        var moved = diff.Moved.ToDictionary(m => AflImport.ImportKey(m.Player, m.From), m => m.To);
        var kept = diff.Removed.Where(r => r.OnList).Select(r => new PoolPlayer(r.Player, r.Club)).ToList();
        var lists = season.Lists.ToDictionary(
            l => l.Key,
            IReadOnlyList<ListEntry> (l) => [.. l.Value.Select(e => moved.TryGetValue(AflImport.ImportKey(e.Player, e.Club), out var to) ? e with { Club = to } : e)]);
        return new(
            season with { Players = [.. Rows, .. kept], Lists = lists },
            AuditAction.Players,
            $"AFL lists imported: {diff.Added.Count} new, {diff.Moved.Count} changed club, {diff.Removed.Count - kept.Count} removed");
    }
}
