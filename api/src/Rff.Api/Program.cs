using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Rff.Api;
using Rff.Data;
using Rff.Domain.Serialization;

var builder = FunctionsApplication.CreateBuilder(args);
builder.ConfigureFunctionsWebApplication();

builder.Services.Configure<LeagueOptions>(builder.Configuration.GetSection("League"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ISignIn, StaticWebAppsSignIn>();
builder.Services.AddSingleton<AgentTokenSignIn>();
builder.Services.AddSingleton<LeagueService>();

// Club lists, player ids and stats, from the feed behind afl.com.au.
builder.Services.AddSingleton(new AflFeed(new HttpClient { Timeout = TimeSpan.FromSeconds(20) }));
builder.Services.AddSingleton<IAflSquads, AflSquads>();
builder.Services.AddSingleton<IAflStats, AflStats>();
builder.Services.AddSingleton<PlayerStatsService>();

// Live updates through Azure SignalR Service (Serverless mode). Without it, apps poll.
if (builder.Configuration.GetConnectionString("SignalR") is { Length: > 0 } signalR)
{
    builder.Services.AddSingleton<ILiveUpdates>(s => new SignalRLiveUpdates(signalR, s.GetRequiredService<Microsoft.Extensions.Logging.ILogger<SignalRLiveUpdates>>()));
}
else
{
    builder.Services.AddSingleton<ILiveUpdates>(NoLiveUpdates.Instance);
}

// Azure SQL in production. Without a connection string (offline dev) seasons live in memory,
// seeded from the season-*.json exports in League:SeedFolder if there are any.
if (builder.Configuration.GetConnectionString("Rff") is { Length: > 0 } connectionString)
{
    builder.Services.AddSqlSeasonStore(connectionString);
}
else
{
    var folder = builder.Configuration["League:SeedFolder"];
    var seed = folder is not null && Directory.Exists(folder)
        ? Directory.GetFiles(folder, "season-*.json").Where(f => !f.EndsWith(".expected.json", StringComparison.Ordinal)).Select(f => SeasonJson.Read(File.ReadAllText(f)))
        : [];
    builder.Services.AddSingleton<ISeasonStore>(new InMemorySeasonStore(seed));
    builder.Services.AddSingleton<IVisitLog, InMemoryVisitLog>();
    builder.Services.AddSingleton<IPlannedPositions, InMemoryPlannedPositions>();
    builder.Services.AddSingleton<IJottings, InMemoryJottings>();
    builder.Services.AddSingleton<IPlayerStats, InMemoryPlayerStats>();
}

await builder.Build().RunAsync();
