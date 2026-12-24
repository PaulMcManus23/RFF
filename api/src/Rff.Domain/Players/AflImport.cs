using System.Globalization;
using System.Text.RegularExpressions;
using Rff.Domain.Lists;

namespace Rff.Domain.Players;

public sealed record ImportError(int Line, string Text, string Reason);

public sealed record ParseResult(IReadOnlyList<PoolPlayer> Rows, IReadOnlyList<ImportError> Errors);

public sealed record MovedPlayer(string Player, string? From, string To);

/// <param name="Player">The league's spelling, which stays.</param>
/// <param name="Import">The import's spelling.</param>
public sealed record RespelledPlayer(string Player, string Import);

public sealed record RemovedPlayer(string Player, string? Club, bool OnList);

/// <param name="Respelled">The same player under another spelling, matched by AFL id or by club, surname and initial.</param>
/// <param name="Moved">Same player, new club (traded). List spots keep the player.</param>
/// <param name="Removed">In the pool but not in the import. Players on a coach's list stay and are flagged.</param>
public sealed record ImportDiff(IReadOnlyList<PoolPlayer> Added, IReadOnlyList<MovedPlayer> Moved, IReadOnlyList<RemovedPlayer> Removed, int Unchanged, IReadOnlyList<RespelledPlayer> Respelled);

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
        ["NMFC"] = "NTH",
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

    /// <summary>What importing <paramref name="rows"/> would change (see <see cref="Match"/> for who is who).</summary>
    public static ImportDiff Diff(Season season, IReadOnlyList<PoolPlayer> rows)
    {
        var (matches, left) = Match(season, rows);
        var taken = ListRules.TakenPlayers(season);
        var added = new List<PoolPlayer>();
        var moved = new List<MovedPlayer>();
        var respelled = new List<RespelledPlayer>();
        var unchanged = 0;
        foreach (var (row, current) in matches)
        {
            if (current is null)
            {
                added.Add(row);
                continue;
            }

            if (!string.Equals(current.Player, row.Player, StringComparison.OrdinalIgnoreCase))
            {
                respelled.Add(new(current.Player, row.Player));
            }

            if (current.Club == row.Club)
            {
                unchanged++;
            }
            else
            {
                moved.Add(new(current.Player, current.Club, row.Club!));
            }
        }

        var removed = left.Select(p => new RemovedPlayer(p.Player, p.Club, taken.ContainsKey(ListRules.PlayerKey(p.Player, p.Club)))).ToList();
        return new(added, moved, removed, unchanged, respelled);
    }

    /// <summary>
    /// Finds who each row is in the season's pool, surest way first:
    /// <list type="number">
    /// <item>the same name (ignoring case) and club: two players can share a name at different clubs</item>
    /// <item>the same AFL id</item>
    /// <item>a trade: the name is left unmatched exactly once on each side</item>
    /// <item>another spelling (Cam, Cameron), for rows with an AFL id: the club, surname and first initial are left exactly once on each side</item>
    /// </list>
    /// Players with different AFL ids are never the same. A row nobody matches is new.
    /// </summary>
    internal static (IReadOnlyList<(PoolPlayer Row, PoolPlayer? Current)> Matches, IReadOnlyList<PoolPlayer> Left) Match(Season season, IReadOnlyList<PoolPlayer> rows)
    {
        var current = new PoolPlayer?[rows.Count];
        var pool = season.Players.ToList();

        void Pair(Func<PoolPlayer, string?> key)
        {
            var open = Enumerable.Range(0, rows.Count).Where(i => current[i] is null).ToLookup(i => key(rows[i]));
            var free = pool.ToLookup(key);
            foreach (var group in open.Where(g => g.Key is not null && g.Count() == 1))
            {
                var row = group.Single();
                if (free[group.Key].Take(2).ToList() is [var match] && (match.AflId is null || rows[row].AflId is null || match.AflId == rows[row].AflId))
                {
                    current[row] = match;
                }
            }

            var found = current.OfType<PoolPlayer>().ToHashSet(ReferenceEqualityComparer.Instance);
            pool.RemoveAll(found.Contains);
        }

        Pair(p => ImportKey(p.Player, p.Club));
        Pair(p => p.AflId?.ToString(CultureInfo.InvariantCulture));
        Pair(p => p.Player.ToLowerInvariant());

        // Only the AFL's own list is sure to be complete enough to read a new spelling as the same player.
        if (rows.All(r => r.AflId is not null))
        {
            Pair(SpellingKey);
        }

        return ([.. rows.Select((r, i) => (r, current[i]))], pool);
    }

    /// <summary>Club, surname and first initial: what two spellings of a name share.</summary>
    private static string? SpellingKey(PoolPlayer player)
    {
        var words = player.Player.ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => string.Concat(w.Where(char.IsAsciiLetterLower)))
            .Where(w => w.Length > 0)
            .ToList();
        return words.Count < 2 ? null : $"{words[0][0]}|{words[^1]}|{player.Club}";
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
        var (matches, left) = AflImport.Match(season, Rows);
        var taken = ListRules.TakenPlayers(season);

        // The league's spelling stays, because lists and teams go by it.
        var pool = matches.Select(m => m.Current is null ? m.Row : m.Current with { Club = m.Row.Club, AflId = m.Row.AflId ?? m.Current.AflId }).ToList();
        var kept = left.Where(p => taken.ContainsKey(ListRules.PlayerKey(p.Player, p.Club))).ToList();
        var linked = matches.Count(m => m.Row.AflId is not null && m.Current?.AflId is null);
        var moved = diff.Moved.ToDictionary(m => AflImport.ImportKey(m.Player, m.From), m => m.To);
        var lists = season.Lists.ToDictionary(
            l => l.Key,
            IReadOnlyList<ListEntry> (l) => [.. l.Value.Select(e => moved.TryGetValue(AflImport.ImportKey(e.Player, e.Club), out var to) ? e with { Club = to } : e)]);
        return new(
            season with { Players = [.. pool, .. kept], Lists = lists },
            AuditAction.Players,
            $"AFL lists imported: {diff.Added.Count} new, {diff.Moved.Count} changed club, {diff.Removed.Count - kept.Count} removed{(linked > 0 ? $", {linked} linked to their AFL profile" : "")}");
    }
}
