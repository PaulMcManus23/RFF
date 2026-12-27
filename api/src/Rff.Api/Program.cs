using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Rff.Api;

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
builder.Services.AddSingleton<IAflFixture, AflFixture>();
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

builder.Services.AddLeagueStorage(builder.Configuration);

await builder.Build().RunAsync();
