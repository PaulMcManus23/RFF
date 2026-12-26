using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Rff.Data;
using Rff.Domain.Serialization;
using Rff.Import;

// rff: league admin jobs that run from a terminal (dev.ps1 and the pipeline call these).
//   rff import-workbook <workbook.xlsx> --year 2025 [--people people.json] [--out folder]
//   rff migrate [--connection "..."]
//   rff load <season-2025.json>... [--replace] [--connection "..."]
//   rff app-user --name rff_app [--connection "..."]   (password from RFF_SQL_APP_PASSWORD)
//   rff backup <file> --store sql|cosmos
//   rff restore <file> --store sql|cosmos [--replace]
//   rff compare <file> --store sql|cosmos
//   rff cosmos-setup   (the emulator only: main.bicep makes the real one)
//   rff agent-token   (a new API token for Claude, and the hash to configure)
// The connection string defaults to RFF_SQL, or RFF_COSMOS. Workbooks, exports, backups and people.json are league data:
// keep them out of git (apps/web/public/data is ignored).
return await Cli.RunAsync(args);

internal static partial class Cli
{
    private const string Usage = """
        rff import-workbook <workbook.xlsx> --year <year> [--people <people.json>] [--out <folder>]
            Reads a season workbook into season-<year>.json and season-<year>.expected.json.
            Also rewrites seasons.json, the list of years exported to that folder.
            people.json maps a coach name to a person id when a name is spelt differently between years.
        rff migrate [--connection <sql>]
            Brings the database schema up to date.
        rff load <season.json>... [--replace] [--connection <sql>]
            Stores exported seasons in the database. --replace overwrites a year that's already there.
        rff app-user --name <user> [--read-only] [--connection <sql>]
            Creates or updates the database user the API signs in as (read and write data, no schema
            changes). The password comes from RFF_SQL_APP_PASSWORD. Azure SQL only (contained users).
            --read-only stops it writing, so nothing changes while the league is copied elsewhere.
        rff backup <file.json> --store sql|cosmos
            Copies everything the league keeps into a file. It has emails and private notes: keep it
            out of the repo.
        rff restore <file.json> --store sql|cosmos [--replace]
            Puts a backup into a store, then reads it back and checks it's the same. --replace deletes
            everything the store has first.
        rff compare <file.json> --store sql|cosmos
            Says what differs between a backup and a store.
        rff cosmos-setup
            Makes the database and container on a Cosmos DB emulator. (main.bicep makes the real one.)
        rff agent-token [--json]
            Makes an API token for an assistant (the RFF MCP server) and the hash the API is configured with.
        The connection string defaults to the RFF_SQL environment variable, or RFF_COSMOS for --store cosmos.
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
                case "agent-token":
                    AgentToken(options.ContainsKey("json"));
                    return 0;
                case "app-user":
                    await AppUserAsync(options);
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

    /// <summary>A contained database user with data read/write only. Safe to run on every deploy.</summary>
    private static async Task AppUserAsync(Dictionary<string, string> options)
    {
        var name = Required(options, "name");
        if (!UserName().IsMatch(name))
        {
            throw new ArgumentException("--name must be letters, digits and underscores.");
        }

        var password = Environment.GetEnvironmentVariable("RFF_SQL_APP_PASSWORD") is { Length: >= 12 } p
            ? p.Replace("'", "''", StringComparison.Ordinal)
            : throw new ArgumentException("Set RFF_SQL_APP_PASSWORD (at least 12 characters).");
        var writes = options.ContainsKey("read-only") ? "DROP" : "ADD";
        var sql = $"""
            IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'{name}')
                CREATE USER [{name}] WITH PASSWORD = N'{password}';
            ELSE
                ALTER USER [{name}] WITH PASSWORD = N'{password}';
            ALTER ROLE db_datareader ADD MEMBER [{name}];
            ALTER ROLE db_datawriter {writes} MEMBER [{name}];
            """;
        await using var db = new RffDbContext(Options(options));
        await db.Database.ExecuteSqlRawAsync(sql);
        Console.WriteLine($"Database user {name} can read{(writes == "ADD" ? " and write" : "")} league data.");
    }

    internal static DbContextOptions<RffDbContext> Options(Dictionary<string, string> options)
    {
        var connection = options.GetValueOrDefault("connection") ?? Environment.GetEnvironmentVariable("RFF_SQL")
            ?? throw new ArgumentException("Give --connection or set RFF_SQL.");
        var builder = new DbContextOptionsBuilder<RffDbContext>();
        DataServices.Configure(builder, connection);
        return builder.Options;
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
                options[name] = i + 1 < args.Length && !args[i + 1].StartsWith("--", StringComparison.Ordinal) && name is not ("replace" or "read-only") ? args[++i] : "true";
            }
            else
            {
                positional.Add(args[i]);
            }
        }

        return (args.FirstOrDefault(), positional, options);
    }

    internal sealed class Contexts(DbContextOptions<RffDbContext> options) : IDbContextFactory<RffDbContext>
    {
        public RffDbContext CreateDbContext() => new(options);
    }

    [System.Text.RegularExpressions.GeneratedRegex("^[A-Za-z_][A-Za-z0-9_]{0,63}$")]
    private static partial System.Text.RegularExpressions.Regex UserName();
}
