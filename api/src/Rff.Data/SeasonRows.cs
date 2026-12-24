using System.Text.Json;
using Rff.Data.Rows;
using Rff.Domain.Serialization;

namespace Rff.Data;

/// <summary>Turns a season into table rows and back. Enums are stored as the web app spells them.</summary>
internal static class SeasonRows
{
    public const string Home = "home";
    public const string Away = "away";

    public static string Name<T>(T value) where T : struct, Enum =>
        JsonSerializer.Serialize(value, SeasonJson.Options).Trim('"');

    public static T Parse<T>(string name) where T : struct, Enum =>
        JsonSerializer.Deserialize<T>($"\"{name}\"", SeasonJson.Options);

    public static string Json<T>(T value) => JsonSerializer.Serialize(value, SeasonJson.Options);

    public static T FromJson<T>(string json) =>
        JsonSerializer.Deserialize<T>(json, SeasonJson.Options) ?? throw new JsonException("Stored JSON is empty.");

    public static string? NormalEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? null : email.Trim();

    public static void Fill(SeasonRow row, Season season)
    {
        row.Status = Name(season.Status);
        row.Settings = Json(season.Settings);
        row.LockedRounds = Json(season.LockedRounds);
    }

    public static IEnumerable<CoachRow> Coaches(Season season) =>
        season.Coaches.Select((c, i) => new CoachRow
        {
            Year = season.Year,
            Id = c.Id,
            Ordinal = i,
            PersonId = c.PersonId,
            Name = c.Name,
            DraftPosition = c.DraftPosition,
            Owed = c.Owed,
            Paid = c.Paid,
            IsAdmin = c.IsAdmin,
        });

    public static IEnumerable<PlayerRow> Players(Season season) =>
        season.Players.Select((p, i) => new PlayerRow { Year = season.Year, Ordinal = i, Name = p.Player, Club = p.Club, AflId = p.AflId });

    public static IEnumerable<ListEntryRow> Lists(Season season) =>
        season.Lists.SelectMany((list, listOrdinal) => list.Value.Select((e, i) => new ListEntryRow
        {
            Year = season.Year,
            CoachId = list.Key,
            Ordinal = i,
            ListOrdinal = listOrdinal,
            Pick = e.Pick,
            Player = e.Player,
            Club = e.Club,
            Change = e.Change,
            Delisted = e.Delisted,
            Replaces = e.Replaces,
            FromRound = e.FromRound,
        }));

    public static IEnumerable<HonourRow> HonourRoll(Season season) =>
        season.HonourRoll.Select((h, i) => new HonourRow
        {
            SeasonYear = season.Year,
            Ordinal = i,
            Year = h.Year,
            Winner = h.Winner,
            RunnerUp = h.RunnerUp,
        });

    public static IEnumerable<RecordRow> Records(Season season) =>
        season.Records.Select((r, i) => new RecordRow
        {
            SeasonYear = season.Year,
            Ordinal = i,
            Round = r.Round,
            Year = r.Year,
            Coach = r.Coach,
            Score = r.Score,
        });

    /// <summary>Rows for the newest <paramref name="count"/> entries of the log (which lists newest first).</summary>
    public static IEnumerable<AuditRow> Audit(Season season, int count) =>
        season.Audit.Take(count).Select((entry, i) => new AuditRow
        {
            Year = season.Year,
            Seq = season.Audit.Count - i,
            At = entry.At,
            By = entry.By,
            Action = Name(entry.Action),
            Detail = entry.Detail,
        });

    public static RoundRow Round(int year, int ordinal, Round round) =>
        new() { Year = year, Number = round.Number, Ordinal = ordinal, Stage = Name(round.Stage), Name = round.Name, AflRound = round.AflRound, LocksAt = round.LocksAt };

    public static IEnumerable<MatchRow> Matches(int year, Round round) =>
        round.Matches.Select((m, i) => new MatchRow { Year = year, Round = round.Number, Ordinal = i, Home = m.Home, Away = m.Away });

    public static IEnumerable<SlotRow> Slots(int year, Round round) =>
        round.Matches.SelectMany((m, matchOrdinal) =>
            SideSlots(year, round.Number, matchOrdinal, Home, m.Home, m.HomeLineup)
                .Concat((m.Away is { } away ? SideSlots(year, round.Number, matchOrdinal, Away, away, m.AwayLineup) : [])));

    private static IEnumerable<SlotRow> SideSlots(int year, int round, int match, string side, string coachId, IReadOnlyList<Slot> lineup) =>
        lineup.Select((s, i) => new SlotRow
        {
            Year = year,
            Round = round,
            Match = match,
            Side = side,
            Ordinal = i,
            CoachId = coachId,
            Pos = Name(s.Pos),
            Player = s.Player,
            Club = s.Club,
            Points = s.Points,
            Goals = Stat(s, Domain.Stat.Goals),
            Behinds = Stat(s, Domain.Stat.Behinds),
            Disposals = Stat(s, Domain.Stat.Disposals),
            Tackles = Stat(s, Domain.Stat.Tackles),
            Hitouts = Stat(s, Domain.Stat.Hitouts),
            Marks = Stat(s, Domain.Stat.Marks),
            Dnp = s.Dnp,
            Note = s.Note,
        });

    private static int? Stat(Slot slot, Stat stat) => slot.Stats is { } stats && stats.TryGetValue(stat, out var v) ? v : null;

    private static Dictionary<Stat, int>? Stats(SlotRow row)
    {
        (Stat Stat, int? Value)[] columns =
        [
            (Domain.Stat.Goals, row.Goals), (Domain.Stat.Behinds, row.Behinds), (Domain.Stat.Disposals, row.Disposals),
            (Domain.Stat.Tackles, row.Tackles), (Domain.Stat.Hitouts, row.Hitouts), (Domain.Stat.Marks, row.Marks),
        ];
        var stats = columns.Where(c => c.Value is not null).ToDictionary(c => c.Stat, c => c.Value!.Value);
        return stats.Count == 0 ? null : stats;
    }

    public static Coach Coach(CoachRow row, string? email) =>
        new(row.Id, row.PersonId, row.Name, row.DraftPosition, Trim(row.Owed), row.Paid) { IsAdmin = row.IsAdmin, Email = email };

    /// <summary>SQL hands back decimals at the column's scale (10.00); the season has 10.</summary>
    private static decimal Trim(decimal value) => value / 1.0000000000000000000000000000m;

    public static ListEntry ListEntry(ListEntryRow row) =>
        new(row.Pick, row.Player, row.Club, row.Change) { Delisted = row.Delisted, Replaces = row.Replaces, FromRound = row.FromRound };

    public static Slot Slot(SlotRow row) =>
        new(Parse<SlotCode>(row.Pos), row.Player, row.Club, row.Points) { Dnp = row.Dnp, Note = row.Note, Stats = Stats(row) };

    public static AuditEntry AuditEntry(AuditRow row) =>
        new(row.At, row.By, Parse<AuditAction>(row.Action), row.Detail);
}
