using Microsoft.Azure.SignalR.Management;
using Microsoft.Extensions.Logging;

namespace Rff.Api;

/// <summary>
/// Live updates through Azure SignalR Service in Serverless mode. Static Web Apps' managed functions
/// only take HTTP, so there are no SignalR bindings: the API hands out client tokens (negotiate) and
/// broadcasts over the service's REST API. Browsers connect to the service directly.
/// </summary>
public sealed partial class SignalRLiveUpdates(string connectionString, ILogger<SignalRLiveUpdates> logger) : ILiveUpdates, IAsyncDisposable
{
    /// <summary>The hub every app joins.</summary>
    public const string Hub = "league";

    /// <summary>The message apps receive, with the year that changed.</summary>
    public const string SeasonChanged = "seasonChanged";

    private readonly SemaphoreSlim gate = new(1, 1);
    private ServiceManager? manager;
    private ServiceHubContext? hub;

    public async Task<LiveConnection?> ConnectAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        var context = await HubAsync(cancellationToken);
        var negotiation = await context.NegotiateAsync(new NegotiationOptions { TokenLifetime = TimeSpan.FromHours(8) }, cancellationToken);
        return new LiveConnection(negotiation.Url!, negotiation.AccessToken!);
    }

    public async Task SeasonChangedAsync(int year, CancellationToken cancellationToken)
    {
        try
        {
            var context = await HubAsync(cancellationToken);
            await context.Clients.All.SendCoreAsync(SeasonChanged, [year], cancellationToken);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            // The change is saved; apps that miss this catch up when they next fetch.
            AnnounceFailed(logger, e, year);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Couldn't announce the {Year} change over SignalR.")]
    private static partial void AnnounceFailed(ILogger logger, Exception exception, int year);

    public async ValueTask DisposeAsync()
    {
        if (hub is not null)
        {
            await hub.DisposeAsync();
        }

        manager?.Dispose();
        gate.Dispose();
    }

    private async Task<ServiceHubContext> HubAsync(CancellationToken cancellationToken)
    {
        if (hub is not null)
        {
            return hub;
        }

        await gate.WaitAsync(cancellationToken);
        try
        {
            manager ??= new ServiceManagerBuilder()
                .WithOptions(o =>
                {
                    o.ConnectionString = connectionString;

                    // REST calls only: no persistent server connection to keep alive between invocations.
                    o.ServiceTransportType = ServiceTransportType.Transient;
                })
                .BuildServiceManager();
            return hub ??= await manager.CreateHubContextAsync(Hub, cancellationToken);
        }
        finally
        {
            gate.Release();
        }
    }
}
