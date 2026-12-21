using ClosedXML.Excel;

namespace Rff.Import.Tests;

/// <summary>
/// A made-up league workbook in the layout the importer reads: eight coaches, every slot scoring
/// 10, with a few twists the tests look for. League data never goes in git; this is not it.
/// </summary>
internal static class TestWorkbook
{
    public static readonly string[] Coaches = ["Alex", "Billie", "Casey", "Drew", "Erin", "Frankie", "Gus", "Hal"];

    /// <summary>The 2024 layout's two extra coaches.</summary>
    public static readonly string[] TenCoaches = [.. Coaches, "Ivy", "Jo"];

    private static readonly string[] Positions = ["F", "F", "F", "M", "M", "M", "T", "R", "EF", "EM", "ET", "ER"];
    private static readonly (int Row, string Name, string Score)[] Sides =
        [(2, "B", "C"), (2, "E", "F"), (2, "I", "J"), (2, "L", "M"), (2, "P", "Q"), (2, "S", "T"), (17, "B", "C"), (17, "E", "F"), (17, "I", "J"), (17, "L", "M")];

    /// <summary>The layout used from 2025: 8 coaches, 21 rounds and a top 4.</summary>
    public static string Save() => Save(Coaches, 21, topFive: false, entryFee: null);

    /// <summary>The 2024 layout: 10 coaches, 18 rounds, a top 5 (with "Final wk2") and a $100 entry fee.</summary>
    public static string Save2024() => Save(TenCoaches, 18, topFive: true, entryFee: 100);

    private static string Save(string[] coaches, int rounds, bool topFive, decimal? entryFee)
    {
        using var workbook = new XLWorkbook();
        for (var round = 1; round <= rounds; round++)
        {
            RoundSheet(workbook.AddWorksheet($"R{round}"), round, coaches.Length);
        }

        var final = rounds;
        RoundSheet(workbook.AddWorksheet("Final wk1"), ++final, 4);
        if (topFive)
        {
            RoundSheet(workbook.AddWorksheet("Final wk2"), ++final, 4);
        }

        RoundSheet(workbook.AddWorksheet("Prelim Final"), ++final, 2);
        RoundSheet(workbook.AddWorksheet("GF - Test Bowl"), ++final, 2);
        Lists(workbook.AddWorksheet("Lists"), coaches);
        Ladder(workbook.AddWorksheet("Ladder"), coaches, rounds, entryFee);
        Results(workbook.AddWorksheet("Results"));
        Players(workbook.AddWorksheet("Players"));
        Honours(workbook.AddWorksheet("HONOUR ROLL"));
        Records(workbook.AddWorksheet("Highest Scores"));

        var path = Path.Combine(Path.GetTempPath(), $"rff-test-{Guid.NewGuid():N}.xlsx");
        workbook.SaveAs(path);
        return path;
    }

    /// <summary>
    /// Every slot scores 10 (a team 80). In round 1, Alex's emergency forward scores 50, which only
    /// counts under best-of: the workbook's 120 says best-of. In round 2 Billie's ruck didn't play.
    /// </summary>
    private static void RoundSheet(IXLWorksheet sheet, int round, int sides)
    {
        for (var s = 0; s < sides; s++)
        {
            var (row, name, score) = Sides[s];
            var coach = TenCoaches[s];
            sheet.Cell($"{name}{row}").Value = coach;
            for (var i = 0; i < 12; i++)
            {
                var r = row + 1 + i;
                sheet.Cell(r, XLHelper.GetColumnNumberFromLetter(name) - 1).Value = Positions[i];
                sheet.Cell($"{name}{r}").Value = $"{coach} Player {i} ({(i % 2 == 0 ? "Geelong" : "COL")})";
                int? points = (round, coach, i) switch
                {
                    (1, "Alex", 8) => 50,
                    (2, "Billie", 7) => null,
                    _ => 10,
                };
                sheet.Cell($"{score}{r}").Value = points is { } p ? p : "DNP - sore";
            }

            // Billie's emergency ruck comes in for the ruck who didn't play, so every team but Alex's in round 1 makes 80.
            sheet.Cell($"{score}{row + 13}").Value = (round, coach) == (1, "Alex") ? 120 : 80;
        }
    }

    /// <summary>Two picks each and a change pick; Alex's pick 2 is delisted (red). A notes column follows the coaches.</summary>
    private static void Lists(IXLWorksheet sheet, string[] coaches)
    {
        for (var c = 0; c < coaches.Length; c++)
        {
            sheet.Cell(2, c + 2).Value = coaches[c];
        }

        sheet.Cell(2, coaches.Length + 2).Value = "-notes-";
        sheet.Cell(4, coaches.Length + 2).Value = "Not a player (ADE)";
        sheet.Cell(4, 1).Value = 1;
        sheet.Cell(5, 1).Value = 2;
        sheet.Cell(6, 1).Value = "D1";
        for (var c = 0; c < coaches.Length; c++)
        {
            sheet.Cell(4, c + 2).Value = $"{coaches[c]} Pick 1 (Sydney)";
            sheet.Cell(5, c + 2).Value = $"{coaches[c]} Pick 2 (SYD)";
        }

        sheet.Cell(5, 2).Style.Fill.BackgroundColor = XLColor.FromArgb(255, 255, 0, 0);
        sheet.Cell(6, 2).Value = "Alex Change (Western Bulldogs)";
    }

    /// <summary>Alex is paid 2 scores of the week on the Ladder but the Results sheet awards one.</summary>
    private static void Ladder(IXLWorksheet sheet, string[] coaches, int rounds, decimal? entryFee)
    {
        sheet.Cell(2, 1).Value = "Draft position";
        for (var i = 0; i < coaches.Length; i++)
        {
            var r = i + 3;
            sheet.Cell(r, 1).Value = coaches.Length - i;
            sheet.Cell(r, 2).Value = coaches[i];
            sheet.Cell(r, 3).Value = rounds;
            sheet.Cell(r, 4).Value = rounds - i;
            sheet.Cell(r, 5).Value = i;
            sheet.Cell(r, 6).Value = 0;
            sheet.Cell(r, 8).Value = 1700;
            sheet.Cell(r, 9).Value = (rounds - i) * 4;
            sheet.Cell(r, 11).Value = i == 0 ? 2 : 0;
            sheet.Cell(r, 14).Value = i == 0 ? 25.5 : 0;
            if (entryFee is { } fee)
            {
                sheet.Cell(r, 15).Value = fee;
            }

            sheet.Cell(r, 20).Value = i == 0 ? "NO" : "YES";
        }
    }

    private static void Results(IXLWorksheet sheet)
    {
        sheet.Cell(1, 1).Value = "Round";
        sheet.Cell(2, 1).Value = 1;
        sheet.Cell(2, 10).Value = "Alex";
        sheet.Cell(3, 1).Value = 2;
        sheet.Cell(3, 10).Value = "Billie";
        sheet.Cell(4, 1).Value = 2;
        sheet.Cell(4, 10).Value = "Casey";
    }

    private static void Players(IXLWorksheet sheet)
    {
        sheet.Cell(1, 1).Value = "Player";
        sheet.Cell(2, 1).Value = "Pool One";
        sheet.Cell(2, 2).Value = "Brisbane Lions";
        sheet.Cell(3, 1).Value = "Pool Two";
        sheet.Cell(3, 2).Value = "GWS";
    }

    private static void Honours(IXLWorksheet sheet)
    {
        sheet.Cell(4, 1).Value = 2029;
        sheet.Cell(4, 2).Value = "Alex";
        sheet.Cell(4, 3).Value = "Billie";
        sheet.Cell(5, 1).Value = 2028;
        sheet.Cell(5, 2).Value = "Casey";
    }

    /// <summary>The round of the record was typed into a date-formatted cell.</summary>
    private static void Records(IXLWorksheet sheet)
    {
        sheet.Cell(3, 2).Value = new DateTime(1900, 1, 5);
        sheet.Cell(3, 3).Value = 2029;
        sheet.Cell(3, 4).Value = "Alex";
        sheet.Cell(3, 5).Value = 200;
    }
}
