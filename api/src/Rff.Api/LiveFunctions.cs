using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;

namespace Rff.Api;

/// <summary>
/// Live updates. The SignalR client calls {url}/negotiate first, so the app connects to /api/live and
/// this answers with where the service is and a token for it.
/// </summary>
public sealed class LiveFunctions(LeagueService league, ISignIn signIn)
{
    private readonly Endpoint endpoint = new(league, signIn);

    [Function("LiveNegotiate")]
    public Task<IActionResult> NegotiateAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "live/negotiate")] HttpRequest request, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await league.ConnectLiveAsync(user, cancellationToken)));
}
