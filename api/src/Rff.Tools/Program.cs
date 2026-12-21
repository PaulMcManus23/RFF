using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Rff.Data;
using Rff.Domain.Serialization;
using Rff.Import;

// rff: league admin jobs that run from a terminal (dev.ps1 and the pipeline call these).
//   rff import-workbook <workbook.xlsx> --year 2025 [--people people.json] [--out folder]
//   rff migrate [--connection "..."]
//   rff load <season-2025.json>... [--replace] [--connection "..."]
// The connection string defaults to RFF_SQL. Workbooks, exports and people.json are league data:
// keep them out of git (apps/web/public/data is ignored).
return await Cli.RunAsync(args);

internal static class Cli
{
    private const string Usage = """
        rff import-workbook <workbook.xlsx> --year <year> [--people <people.json>] [--out <folder>]
            Reads a season workbook into season-<year>.json and season-<year>.expected.json.
            people.json maps a coach name to a person id when a name is spelt differently between years.
        rff migrate [--connection <sql>]
            Brings the database schema up to date.
        rff load <season.json>... [--replace] [--connection <sql>]
            Stores exported seasons in the database. --replace overwrites a year that's already there.
        The connection string defaults to the RFF_SQL environment variable.
        """;

    public static async Task<int> RunAsync(string[] args)
    {
        try
        {
            var (command, positional, options) = Parse(args);
            switch (command)
            {
                case "import-workbook" when positional is [var path]:
                    ImportWorkbook(path, options);
                    return 0;
                case "migrate":
                    await using (var db = new RffDbContext(Options(options)))
                    {
                        await db.Database.MigrateAsync();
                    }

                    Console.WriteLine("Database is up to date.");
                    return 0;
                case "load" when positional.Count > 0:
                    await LoadAsync(positional, options);
                    return 0;
                default:
                    Console.Error.WriteLine(Usage);
                    return 2;
            }
        }
        catch (Exception e) when (e is ArgumentException or FormatException or IOException or JsonException or Rff.Application.ConflictException)
        {
            Console.Error.WriteLine(e.Message);
            return 1;
        }
    }

    private static void ImportWorkbook(string path, Dictionary<string, string> options)
    {
        var year = int.Parse(Required(options, "year"), System.Globalization.CultureInfo.InvariantCulture);
        var people = options.TryGetValue("people", out var peopleFile)
            ? JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(peopleFile)) ?? []
            : [];
        var output = options.GetValueOrDefault("out") ?? ".";
        var result = WorkbookImport.Read(path, year, people);

        Directory.CreateDirectory(output);
        File.WriteAllText(Path.Combine(output, $"season-{year}.json"), SeasonJson.Write(result.Season));
        File.WriteAllText(Path.Combine(output, $"season-{year}.expected.json"), JsonSerializer.Serialize(result.Expected, SeasonJson.Options));
        Console.WriteLine($"Wrote season-{year}.json and season-{year}.expected.json to {Path.GetFullPath(output)}.");
        foreach (var note in result.Notes)
        {
            Console.WriteLine($"  {note}");
        }
    }

    private static async Task LoadAsync(IReadOnlyList<string> files, Dictionary<string, string> options)
    {
        var factory = new Contexts(Options(options));
        await using var db = factory.CreateDbContext();
        var store = new SqlSeasonStore(factory);
        foreach (var file in files)
        {
            var season = SeasonJson.Read(await File.ReadAllTextAsync(file));
            if (options.ContainsKey("replace"))
            {
                await db.Seasons.Where(s => s.Year == season.Year).ExecuteDeleteAsync();
            }

            await store.AddAsync(season, CancellationToken.None);
            Console.WriteLine($"Stored {season.Year}: {season.Coaches.Count} coaches, {season.Rounds.Count} rounds.");
        }
    }

    private static DbContextOptions<RffDbContext> Options(Dictionary<string, string> options)
    {
        var connection = options.GetValueOrDefault("connection") ?? Environment.GetEnvironmentVariable("RFF_SQL")
            ?? throw new ArgumentException("Give --connection or set RFF_SQL.");
        var builder = new DbContextOptionsBuilder<RffDbContext>();
        DataServices.Configure(builder, connection);
        return builder.Options;
    }

    private static string Required(Dictionary<string, string> options, string name) =>
        options.GetValueOrDefault(name) ?? throw new ArgumentException($"--{name} is required.");

    private static (string? Command, List<string> Positional, Dictionary<string, string> Options) Parse(string[] args)
    {
        var positional = new List<string>();
        var options = new Dictionary<string, string>();
        for (var i = 1; i < args.Length; i++)
        {
            if (args[i].StartsWith("--", StringComparison.Ordinal))
            {
                var name = args[i][2..];
                options[name] = i + 1 < args.Length && !args[i + 1].StartsWith("--", StringComparison.Ordinal) && name != "replace" ? args[++i] : "true";
            }
            else
            {
                positional.Add(args[i]);
            }
        }

        return (args.FirstOrDefault(), positional, options);
    }

    private sealed class Contexts(DbContextOptions<RffDbContext> options) : IDbContextFactory<RffDbContext>
    {
        public RffDbContext CreateDbContext() => new(options);
    }
}
