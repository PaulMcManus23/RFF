using Microsoft.Azure.Cosmos;
using Rff.Application;
using Rff.Cosmos;
using Rff.Domain.Serialization;

/// <summary>Copies the whole league between Cosmos DB and a file, or loads seasons into it.</summary>
internal static class Backups
{
    public static ILeagueBackups For(Dictionary<string, string> options) => new CosmosBackups(League(options));

    public static async Task SaveAsync(string file, ILeagueBackups store)
    {
        RefuseInRepo(file);
        var backup = await store.ReadAsync(CancellationToken.None);
        var folder = Path.GetDirectoryName(Path.GetFullPath(file))!;
        Directory.CreateDirectory(folder);
        await File.WriteAllTextAsync(file, backup.Write());
        if (!OperatingSystem.IsWindows())
        {
            // It has emails and private notes: for whoever ran this only.
            File.SetUnixFileMode(file, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        }

        Console.WriteLine($"Saved {Path.GetFullPath(file)}: {Summary(backup)}.");
    }

    public static async Task<bool> RestoreAsync(string file, ILeagueBackups store, bool replace)
    {
        var backup = LeagueBackup.Read(await File.ReadAllTextAsync(file));
        if (replace)
        {
            await store.EmptyAsync(CancellationToken.None);
        }

        await store.RestoreAsync(backup, CancellationToken.None);
        Console.WriteLine($"Restored {Summary(backup)}. Checking it...");
        return Report(backup.DifferencesFrom(await store.ReadAsync(CancellationToken.None)));
    }

    public static async Task<bool> CompareAsync(string file, ILeagueBackups store) =>
        Report(LeagueBackup.Read(await File.ReadAllTextAsync(file)).DifferencesFrom(await store.ReadAsync(CancellationToken.None)));

    public static async Task LoadAsync(IReadOnlyList<string> files, Dictionary<string, string> options)
    {
        var store = new CosmosSeasonStore(League(options));
        foreach (var file in files)
        {
            var season = SeasonJson.Read(await File.ReadAllTextAsync(file));
            await store.LoadAsync(season, options.ContainsKey("replace"), CancellationToken.None);
            Console.WriteLine($"Stored {season.Year}: {season.Coaches.Count} coaches, {season.Rounds.Count} rounds.");
        }
    }

    public static async Task SetUpEmulatorAsync(Dictionary<string, string> options)
    {
        using var client = CosmosServices.Client(CosmosConnection(options));
        await client.CreateAsync(CosmosServices.Database, CancellationToken.None);
        Console.WriteLine("The Cosmos DB emulator has RFF's container.");
    }

    private static bool Report(IReadOnlyList<string> differences)
    {
        Console.WriteLine(differences.Count == 0 ? "The two are the same." : $"Different: {string.Join(", ", differences)}.");
        return differences.Count == 0;
    }

    /// <summary>How much there is, never what: this is printed where others may read it.</summary>
    private static string Summary(LeagueBackup b) =>
        $"{b.Seasons.Count} seasons, {b.People.Count} people, {b.Jottings.Sum(j => j.Jottings.Count)} draft notes, {b.Visitors.Count} visitors, {b.Stats.Count} rounds of stats";

    private static Container League(Dictionary<string, string> options) =>
        CosmosServices.Client(CosmosConnection(options)).GetContainer(CosmosServices.Database, CosmosServices.Container);

    private static string CosmosConnection(Dictionary<string, string> options) =>
        // Old notes say --store sql. Ignoring it could empty the live league with --replace.
        options.GetValueOrDefault("store", "cosmos") != "cosmos" ? throw new ArgumentException("The league is kept in Cosmos DB only: leave out --store.")
        : options.GetValueOrDefault("connection") ?? Environment.GetEnvironmentVariable("RFF_COSMOS") ?? throw new ArgumentException("Give --connection or set RFF_COSMOS.");

    private static void RefuseInRepo(string file)
    {
        for (var folder = Directory.GetParent(Path.GetFullPath(file)); folder is not null; folder = folder.Parent)
        {
            if (Path.Exists(Path.Combine(folder.FullName, ".git")))
            {
                throw new ArgumentException("A backup has emails and private notes, and the repo is public. Save it outside the repo.");
            }
        }
    }
}
