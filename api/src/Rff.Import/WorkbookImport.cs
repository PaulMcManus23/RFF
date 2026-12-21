using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Rff.Domain.Commands;
using Rff.Domain.Players;
using Rff.Domain.Scoring;
using Match = Rff.Domain.Match;

namespace Rff.Import;

/// <summary>What the workbook itself says, to check the rules engine against.</summary>
public sealed record WorkbookFigures(int Season, IReadOnlyList<MatchFigures> Matches, IReadOnlyList<LadderFigures> Ladder);

public sealed record MatchFigures(int Round, int Match, int HomeTotal, int AwayTotal);

public sealed record LadderFigures(
    string Coach, int Played, int Won, int Lost, int Drawn, int PointsFor, int LadderPoints,
    decimal Sow, decimal SowMoney, decimal Prize, decimal Balance, decimal SowByResults)
{
    /// <summary>Set when the Ladder sheet and the Results sheet disagree about score of the week.</summary>
    public string? Disputed { get; init; }
}

/// <summary>A workbook read into a season, with what didn't add up.</summary>
public sealed record WorkbookSeason(Season Season, WorkbookFigures Expected, IReadOnlyList<string> Notes);

/// <summary>
/// Reads one season's league workbook (sheets R1 to the last round, finals sheets, Lists, Ladder,
/// Results, Players, HONOUR ROLL and Highest Scores) into a completed season. From 2025: 21 rounds,
/// 8 coaches and a top 4. From 2021 to 2024: 18 rounds, 10 coaches and a top 5 with a "Final wk2" sheet.
/// 2020: 12 rounds, 11 coaches with a bye each week, and two emergencies for any position.
/// </summary>
public static partial class WorkbookImport
{
    private const string RedFill = "FFFF0000";

    private const string Bye = "Bye";

    /// <summary>The Ladder sheet's stand-in for the bye.</summary>
    private const string ByeOnLadder = "??";

    /// <param name="people">
    /// Coach names that belong to a person under another id, when a name is spelt differently from
    /// one workbook to the next. Kept outside git with the workbooks.
    /// </param>
    public static WorkbookSeason Read(string path, int year, IReadOnlyDictionary<string, string>? people = null)
    {
        using var workbook = new XLWorkbook(path);
        return new Reader(workbook, year, people ?? new Dictionary<string, string>()).Read();
    }

    private sealed record Side(int Row, string NameColumn, string ScoreColumn);

    /// <summary>The slots of a team, in the order every sheet lists them.</summary>
    private static readonly SlotCode[] PositionEmergencies =
    [
        SlotCode.F, SlotCode.F, SlotCode.F, SlotCode.M, SlotCode.M, SlotCode.M,
        SlotCode.T, SlotCode.R, SlotCode.EF, SlotCode.EM, SlotCode.ET, SlotCode.ER,
    ];

    /// <summary>The same in 2020, whose E1 and E2 cover any position.</summary>
    private static readonly SlotCode[] AnyEmergencies = [.. PositionEmergencies[..8], SlotCode.EA, SlotCode.EA];

    /// <summary>"Name (Club)", with an R or B after it for a rookie. The closing bracket is sometimes missing.</summary>
    [GeneratedRegex(@"^(.*?)\s*\(([^()]+)(?:\)\s*[RB]?)?$", RegexOptions.IgnoreCase)]
    private static partial Regex PlayerAndClub();

    [GeneratedRegex(@"\s*\(v?c\)", RegexOptions.IgnoreCase)]
    private static partial Regex Captain();

    /// <summary>A list row that holds a player: a pick number, or D1, D2… for a change.</summary>
    [GeneratedRegex(@"^D?\d+$")]
    private static partial Regex PickLabel();

    [GeneratedRegex(@"^R\d+$")]
    private static partial Regex RoundSheet();

    private sealed class Reader(XLWorkbook workbook, int year, IReadOnlyDictionary<string, string> people)
    {
        private readonly List<MatchFigures> matches = [];
        private readonly List<string> notes = [];
        private int bestOfAgrees;
        private int emergenciesAgree;
        private int sides;
        private decimal? entryFee;
        private readonly List<PoolPlayer> pool = Pool(workbook);
        private readonly SlotCode[] slotOrder = Text(workbook.Worksheet("R1").Cell("A11")) == "E1" ? AnyEmergencies : PositionEmergencies;

        /// <summary>Each match on a round sheet: the header row, the name column and the score column of each side.</summary>
        private (Side Home, Side Away)[] Blocks
        {
            get
            {
                // The second row of matches starts after the first's slots, its totals and a gap.
                var second = 2 + slotOrder.Length + 3;
                return
                [
                    (new(2, "B", "C"), new(2, "E", "F")),
                    (new(2, "I", "J"), new(2, "L", "M")),
                    (new(2, "P", "Q"), new(2, "S", "T")),
                    (new(second, "B", "C"), new(second, "E", "F")),
                    (new(second, "I", "J"), new(second, "L", "M")),
                    (new(second, "P", "Q"), new(second, "S", "T")),
                ];
            }
        }

        /// <summary>The rounds played: 2020 has sheets for a full season but stopped at 12.</summary>
        private int RegularRounds => workbook.Worksheets.Count(s => RoundSheet().IsMatch(s.Name) && Blocks.Any(b => Total(s, b.Home) > 0 || Total(s, b.Away) > 0));

        private bool TopFive => workbook.Worksheets.Contains("Final wk2");

        public WorkbookSeason Read()
        {
            var games = (LadderNames().Count() + 1) / 2;
            if (games > Blocks.Length)
            {
                throw new InvalidOperationException($"A round sheet holds at most {Blocks.Length} matches; the ladder has {games * 2} coaches.");
            }

            var rounds = Enumerable.Range(1, RegularRounds)
                .Select(n => new Round(n, Stage.Regular, $"Round {n}", Matches(workbook.Worksheet($"R{n}"), n, Blocks[..games])))
                .Concat(Finals())
                .ToList();
            var (lists, listOrder) = Lists(LadderNames().Select(CoachId).ToHashSet());
            var (coaches, ladder) = Ladder(listOrder);

            // A tie means the season can't tell the rules apart: use the rule of the day (best-of began in 2026).
            var scoring = bestOfAgrees > emergenciesAgree || (bestOfAgrees == emergenciesAgree && year >= 2026)
                ? TeamScoring.BestOf
                : TeamScoring.Emergencies;
            notes.Insert(0, $"{year}: team totals agree with best-of {bestOfAgrees}/{sides}, emergencies {emergenciesAgree}/{sides}; using {Spell(scoring)}.");

            var season = new Season(
                year,
                SeasonStatus.Complete,
                [.. rounds.Select(r => r.Number)],
                CreateSeason.DefaultSettings with
                {
                    TeamScoring = scoring,
                    ScoreEntry = ScoreEntry.Points,
                    FinalsFormat = TopFive ? FinalsFormat.Top5 : FinalsFormat.Top4,
                    Slots = slotOrder,
                    EntryFee = entryFee ?? CreateSeason.DefaultSettings.EntryFee,
                },
                coaches,
                rounds,
                lists,
                pool,
                HonourRoll(),
                Records(),
                []);
            return new WorkbookSeason(season, new WorkbookFigures(year, matches, ladder), notes);
        }

        private IEnumerable<Round> Finals()
        {
            var grand = workbook.Worksheets.FirstOrDefault(s => s.Name.StartsWith("GF", StringComparison.Ordinal)) ?? workbook.Worksheet("Enchilada Bowl");
            var grandName = grand.Name == "GF" ? "Grand final" : $"{grand.Name.Split(" - ", 2)[^1].Trim()} {Roman(year - 2000)}";
            var prelim = workbook.Worksheet(workbook.Worksheets.Contains("Prelim Final") ? "Prelim Final" : "Final wk3");
            var round = RegularRounds;
            yield return new Round(++round, Stage.Finals1, "Finals week 1", Matches(workbook.Worksheet("Final wk1"), round, Blocks[..2]));
            if (TopFive)
            {
                yield return new Round(++round, Stage.Finals2, "Finals week 2", Matches(workbook.Worksheet("Final wk2"), round, WeekTwoBlocks()));
            }

            yield return new Round(++round, Stage.Prelim, "Preliminary final", Matches(prelim, round, Blocks[..1]));
            yield return new Round(++round, Stage.Grand, grandName, Matches(grand, round, Blocks[..1]));
        }

        /// <summary>The top side's game first, whichever way round the sheet has them (2023 has it second).</summary>
        private IEnumerable<(Side Home, Side Away)> WeekTwoBlocks()
        {
            var sheet = workbook.Worksheet("Final wk2");
            var top = CoachId(LadderNames().First());
            bool HasTop((Side Home, Side Away) b) =>
                new[] { b.Home, b.Away }.Any(side => CoachId(Text(sheet.Cell($"{side.NameColumn}{side.Row}"))) == top);
            return Blocks[..2].OrderByDescending(HasTop);
        }

        private List<Match> Matches(IXLWorksheet sheet, int round, IEnumerable<(Side Home, Side Away)> blocks) =>
            [.. blocks.Select((b, i) =>
            {
                if (IsBye(sheet, b.Home) || IsBye(sheet, b.Away))
                {
                    var (coach, slots, total) = Team(sheet, IsBye(sheet, b.Home) ? b.Away : b.Home, round, i, "bye");
                    matches.Add(new MatchFigures(round, i, total, 0));
                    return new Match(coach, null, slots, []);
                }

                var (home, homeSlots, homeTotal) = Team(sheet, b.Home, round, i, "home");
                var (away, awaySlots, awayTotal) = Team(sheet, b.Away, round, i, "away");
                matches.Add(new MatchFigures(round, i, homeTotal, awayTotal));
                return new Match(home, away, homeSlots, awaySlots);
            })];

        /// <summary>A side with no coach: "Bye", or in one 2020 round a lookup that found nothing.</summary>
        private static bool IsBye(IXLWorksheet sheet, Side side) =>
            Text(sheet.Cell($"{side.NameColumn}{side.Row}")) is Bye or "#N/A";

        private int Total(IXLWorksheet sheet, Side side) => (int)Number(sheet.Cell($"{side.ScoreColumn}{side.Row + slotOrder.Length + 1}"));

        private (string Coach, List<Slot> Slots, int Total) Team(IXLWorksheet sheet, Side side, int round, int match, string label)
        {
            var coach = CoachId(Text(sheet.Cell($"{side.NameColumn}{side.Row}")));
            var posColumn = XLHelper.GetColumnNumberFromLetter(side.NameColumn) - 1;
            var slots = Enumerable.Range(side.Row + 1, slotOrder.Length).Select(r =>
            {
                var (player, club) = Player(Text(sheet.Cell($"{side.NameColumn}{r}")));
                var pos = Text(sheet.Cell(r, posColumn)) is { Length: > 0 } code && code is not ("E1" or "E2") ? Enum.Parse<SlotCode>(code) : slotOrder[r - side.Row - 1];
                var score = sheet.Cell($"{side.ScoreColumn}{r}").CachedValue;
                return score.IsNumber
                    ? new Slot(pos, player, club, (int)score.GetNumber())
                    : score.IsText && score.GetText().Trim() is { Length: > 0 } note
                        ? new Slot(pos, player, club, null) { Dnp = true, Note = note }
                        : new Slot(pos, player, club, null);
            }).ToList();
            var total = Total(sheet, side);

            var bestOf = LineupScorers.Score(slots, TeamScoring.BestOf).Total == total;
            var emergencies = LineupScorers.Score(slots, TeamScoring.Emergencies).Total == total;
            bestOfAgrees += bestOf ? 1 : 0;
            emergenciesAgree += emergencies ? 1 : 0;
            sides++;
            if (!bestOf || !emergencies)
            {
                notes.Add($"Round {round} match {match} {label}: workbook {total}, best-of {LineupScorers.Score(slots, TeamScoring.BestOf).Total}, emergencies {LineupScorers.Score(slots, TeamScoring.Emergencies).Total}.");
            }

            return (coach, slots, total);
        }

        private IEnumerable<string> LadderNames()
        {
            var sheet = workbook.Worksheet("Ladder");
            for (var r = 3; !sheet.Cell(r, 2).IsEmpty(); r++)
            {
                if (Text(sheet.Cell(r, 2)) is var name and not ByeOnLadder)
                {
                    yield return name;
                }
            }
        }

        /// <summary>
        /// Each coach's list is a column headed with their name (other columns are the sheet's own
        /// notes). In 2020 each has a second column, with a Y beside a delisted player.
        /// </summary>
        private (Dictionary<string, IReadOnlyList<ListEntry>> Lists, List<string> Order) Lists(HashSet<string> coachIds)
        {
            var sheet = workbook.Worksheet("Lists");
            var lists = new Dictionary<string, IReadOnlyList<ListEntry>>();
            var order = new List<string>();
            var paired = Text(sheet.Cell(3, 3)) == "Delisted";
            for (var c = 2; !sheet.Cell(2, c).IsEmpty(); c += paired ? 2 : 1)
            {
                var name = Text(sheet.Cell(2, c));
                if (!coachIds.Contains(CoachId(name)))
                {
                    continue;
                }

                order.Add(name);
                var picks = new List<ListEntry>();
                for (var r = 4; r < 40; r++)
                {
                    var cell = sheet.Cell(r, c);
                    if (Text(cell) is not { Length: > 0 } text)
                    {
                        continue;
                    }

                    var label = sheet.Cell(r, 1).CachedValue;
                    if (!PickLabel().IsMatch(label.ToString(CultureInfo.InvariantCulture).Trim()))
                    {
                        continue; // the 2021 and 2022 sheets list supplementary clubs under the players
                    }

                    var (player, club) = Player(text);
                    var delisted = paired ? Text(sheet.Cell(r, c + 1)) == "Y" : cell.Style.Fill.BackgroundColor is { ColorType: XLColorType.Color } fill && fill.Color.ToArgb().ToString("X8", CultureInfo.InvariantCulture) == RedFill;
                    picks.Add(new ListEntry(label.IsNumber ? ((int)label.GetNumber()).ToString(CultureInfo.InvariantCulture) : label.ToString(CultureInfo.InvariantCulture).Trim(), player, club, label.IsText)
                    {
                        Delisted = delisted ? true : null,
                    });
                }

                lists[CoachId(name)] = picks;
            }

            return (lists, order);
        }

        private (List<Coach> Coaches, List<LadderFigures> Ladder) Ladder(List<string> listOrder)
        {
            var sheet = workbook.Worksheet("Ladder");
            var byResults = SowByResults();
            var hasDraftColumn = Text(sheet.Cell(2, 1)) == "Draft position";
            var balanceColumn = Text(sheet.Cell(2, 18)) == "Balance" ? 18 : 19;
            var coaches = new List<Coach>();
            var ladder = new List<LadderFigures>();
            for (var r = 3; !sheet.Cell(r, 2).IsEmpty(); r++)
            {
                decimal Get(int column) => (decimal)Number(sheet.Cell(r, column));
                var name = Text(sheet.Cell(r, 2));
                if (name == ByeOnLadder)
                {
                    continue;
                }

                var id = CoachId(name);
                var draft = hasDraftColumn ? (int)Get(1) : listOrder.IndexOf(name) + 1;
                var owed = Get(14);
                if (sheet.Cell(r, 15).CachedValue.IsNumber)
                {
                    // "This season": the entry fee ($100 in 2024, $125 from 2025). A coach charged less
                    // than the fee had already paid the rest, so that's carried over to them.
                    entryFee ??= Get(15);
                    owed += entryFee.Value - Get(15);
                }

                coaches.Add(new Coach(id, id, name, draft, owed, Text(sheet.Cell(r, 20)) == "YES"));

                var sowByResults = Math.Round(byResults.GetValueOrDefault(id), 6);
                var row = new LadderFigures(id, (int)Get(3), (int)Get(4), (int)Get(5), (int)Get(6), (int)Get(8), (int)Get(9), Get(11), Get(16), Get(17), Get(balanceColumn), sowByResults);
                if (Math.Abs(sowByResults - row.Sow) > 0.000001m)
                {
                    row = row with { Disputed = $"Ladder pays {row.Sow:0.0#} SOW, Results sheet awards {sowByResults:0.##}" };
                    notes.Add($"{name}: {row.Disputed}.");
                }

                ladder.Add(row);
            }

            return ([.. coaches.OrderBy(c => c.DraftPosition)], ladder);
        }

        /// <summary>
        /// Score of the week as the Results sheet awards it (a tie splits it). The 2020 sheet names no
        /// winners, so there it's whoever has the sheet's highest score each round.
        /// </summary>
        private Dictionary<string, decimal> SowByResults()
        {
            var sheet = workbook.Worksheet("Results");
            var rows = sheet.RowsUsed().Skip(1).Where(row => !row.Cell(1).IsEmpty()).ToList();
            var named = rows.Where(row => Text(row.Cell(10)).Length > 0).ToList();
            var winners = named.Count > 0
                ? named.GroupBy(row => Text(row.Cell(1)), row => CoachId(Text(row.Cell(10)))).Select(g => g.ToList())
                : rows.SelectMany(row => new[] { (3, 11), (4, 12) }, (row, c) => (Round: Text(row.Cell(1)), Score: Number(row.Cell(c.Item1)), Coach: Text(row.Cell(c.Item2))))
                    .Where(s => s.Score > 0)
                    .GroupBy(s => s.Round)
                    .Select(g => g.Where(s => s.Score == g.Max(x => x.Score)).Select(s => CoachId(s.Coach)).ToList());
            var shares = new Dictionary<string, decimal>();
            foreach (var names in winners)
            {
                foreach (var name in names)
                {
                    shares[name] = shares.GetValueOrDefault(name) + (1m / names.Count);
                }
            }

            return shares;
        }

        /// <summary>The Players sheet. The club is in the column headed Team (column 2 or 3).</summary>
        private static List<PoolPlayer> Pool(XLWorkbook workbook)
        {
            var sheet = workbook.Worksheet("Players");
            var team = Text(sheet.Cell(1, 3)) == "Team" ? 3 : 2;
            return [.. sheet.RowsUsed().Skip(1)
                .Where(row => Text(row.Cell(1)).Length > 0 && Text(row.Cell(team)).Length > 0)
                .Select(row => new PoolPlayer(WithoutCaptaincy(Text(row.Cell(1))), Club(Text(row.Cell(team)))))];
        }

        private List<HonourRollEntry> HonourRoll()
        {
            var sheet = workbook.Worksheet("HONOUR ROLL");
            var roll = new List<HonourRollEntry>();
            int? year = null;
            for (var r = 4; r < 40; r++)
            {
                if (sheet.Cell(r, 1).CachedValue.IsNumber)
                {
                    year = (int)Number(sheet.Cell(r, 1));
                }

                if (year is { } y && Text(sheet.Cell(r, 2)) is { Length: > 0 } winner)
                {
                    roll.Add(new HonourRollEntry(y, winner, Text(sheet.Cell(r, 3)) is { Length: > 0 } runnerUp ? runnerUp : null));
                }
            }

            return roll;
        }

        private List<RecordScore> Records()
        {
            var sheet = workbook.Worksheet("Highest Scores");
            return [.. sheet.RowsUsed().Where(row => row.RowNumber() >= 3 && row.Cell(5).CachedValue.IsNumber)
                .Select(row => new RecordScore(
                    RoundLabel(row.Cell(2).CachedValue),
                    (int)Number(row.Cell(3)),
                    Text(row.Cell(4)),
                    (int)Number(row.Cell(5))))];
        }

        /// <summary>A round number, even when the cell was formatted as a date (5 shows as 5 Jan 1900).</summary>
        private static string RoundLabel(XLCellValue value) =>
            value.IsNumber ? ((int)value.GetNumber()).ToString(CultureInfo.InvariantCulture)
            : value.IsDateTime ? (value.GetDateTime() - new DateTime(1899, 12, 31)).Days.ToString(CultureInfo.InvariantCulture)
            : value.ToString(CultureInfo.InvariantCulture).Trim();

        private string CoachId(string name) => people.TryGetValue(name.Trim(), out var id) ? id : Setup.CoachIdFor(name);

        private (string Player, string? Club) Player(string text)
        {
            var name = WithoutCaptaincy(text);
            return PlayerAndClub().Match(name) is { Success: true } m ? (m.Groups[1].Value.Trim(), Club(m.Groups[2].Value)) : (name, OnlyClubOf(name));
        }

        /// <summary>A player typed without a club takes the pool's, when just one player has the name.</summary>
        private string? OnlyClubOf(string player) =>
            pool.Where(p => string.Equals(p.Player, player, StringComparison.OrdinalIgnoreCase)).ToList() is [var only] ? only.Club : null;

        private static string WithoutCaptaincy(string text) => Captain().Replace(text, "").Trim();

        private static string Club(string raw) =>
            AflImport.ClubCode(raw) ?? throw new FormatException($"Unknown club '{raw}'.");

        private static string Text(IXLCell cell) => cell.CachedValue.ToString(CultureInfo.InvariantCulture).Trim();

        private static double Number(IXLCell cell) => cell.CachedValue is { IsNumber: true } v ? v.GetNumber() : 0;

        private static string Spell(TeamScoring scoring) => scoring == TeamScoring.BestOf ? "best-of" : "emergencies";

        private static string Roman(int n)
        {
            var result = "";
            foreach (var (value, numeral) in new[] { (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I") })
            {
                for (; n >= value; n -= value)
                {
                    result += numeral;
                }
            }

            return result;
        }
    }
}
