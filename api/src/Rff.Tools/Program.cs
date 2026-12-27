using System.Text.Json;
using Rff.Domain.Serialization;
using Rff.Import;

// rff: league admin jobs that run from a terminal (dev.ps1 calls some of these).
//   rff import-workbook <workbook.xlsx> --year 2025 [--people people.json] [--out folder]
//   rff load <season-2025.json>... [--replace] [--connection "..."]
//   rff backup <file> [--connection "..."]
//   rff restore <file> [--replace] [--connection "..."]
//   rff compare <file> [--connection "..."]
//   rff cosmos-setup   (the emulator only: main.bicep makes the real one)
//   rff agent-token   (a new API token for Claude, and the hash to configure)
// The connection string defaults to RFF_COSMOS. Workbooks, exports, backups and people.json are league data:
// keep them out of git (apps/web/public/data is ignored).
return await Cli.RunAsync(args);

internal static class Cli
{
    private const string Usage = """
        rff import-workbook <workbook.xlsx> --year <year> [--people <people.json>] [--out <folder>]
            Reads a season workbook into season-<year>.json and season-<year>.expected.json.
            Also rewrites seasons.json, the list of years exported to that folder.
            people.json maps a coach name to a person id when a name is spelt differently between years.
        rff load <season.json>... [--replace] [--connection <cosmos>]
            Stores exported seasons in the database. --replace overwrites a year that's already there,
            keeping its coaches' sign-ins and draft notes.
        rff backup <file.json> [--connection <cosmos>]
            Copies everything the league keeps into a file. It has emails and private notes: keep it
            out of the repo.
        rff restore <file.json> [--replace] [--connection <cosmos>]
            Puts a backup into the database, then reads it back and checks it's the same. --replace
            deletes everything the database has first.
        rff compare <file.json> [--connection <cosmos>]
            Says what differs between a backup and the database.
        rff cosmos-setup
            Makes the database and container on a Cosmos DB emulator. (main.bicep makes the real one.)
        rff agent-token [--json]
            Makes an API token for an assistant (the RFF MCP server) and the hash the API is configured with.
        The connection string defaults to the RFF_COSMOS environment variable.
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
                case "agent-token":
                    AgentToken(options.ContainsKey("json"));
                    return 0;
                case "backup" when positional is [var file]:
                    await Backups.SaveAsync(file, Backups.For(options));
                    return 0;
                case "restore" when positional is [var file]:
                    return await Backups.RestoreAsync(file, Backups.For(options), options.ContainsKey("replace")) ? 0 : 1;
                case "compare" when positional is [var file]:
                    return await Backups.CompareAsync(file, Backups.For(options)) ? 0 : 1;
                case "cosmos-setup":
                    await Backups.SetUpEmulatorAsync(options);
                    return 0;
                case "load" when positional.Count > 0:
                    await Backups.LoadAsync(positional, options);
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
        WriteSeasonIndex(output);
        Console.WriteLine($"Wrote season-{year}.json and season-{year}.expected.json to {Path.GetFullPath(output)}.");
        foreach (var note in result.Notes)
        {
            Console.WriteLine($"  {note}");
        }
    }

    /// <summary>seasons.json: the years exported to a folder, which the preview build's season switcher lists.</summary>
    private static void WriteSeasonIndex(string output)
    {
        var years = Directory.EnumerateFiles(output, "season-*.json")
            .Select(Path.GetFileNameWithoutExtension)
            .Select(name => int.TryParse(name!["season-".Length..], System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var y) ? y : 0)
            .Where(y => y > 0)
            .Order()
            .ToArray();
        File.WriteAllText(Path.Combine(output, "seasons.json"), JsonSerializer.Serialize(years));
    }

    private static void AgentToken(bool json)
    {
        var (token, hash) = Rff.Application.AgentTokens.Create();
        if (json)
        {
            Console.WriteLine(JsonSerializer.Serialize(new { token, hash }));
            return;
        }

        Console.WriteLine($"""
            Token (give this to the RFF MCP server as RFF_AGENT_TOKEN; it isn't stored anywhere else):
              {token}

            Hash (add it to the RFF_AGENT_TOKEN_HASHES secret in the GitHub production environment, comma-separated):
              {hash}

            To revoke the token, remove its hash and redeploy.
            """);
    }

    internal static string Required(Dictionary<string, string> options, string name) =>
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
                options[name] = i + 1 < args.Length && !args[i + 1].StartsWith("--", StringComparison.Ordinal) && name is not "replace" ? args[++i] : "true";
            }
            else
            {
                positional.Add(args[i]);
            }
        }

        return (args.FirstOrDefault(), positional, options);
    }
}
