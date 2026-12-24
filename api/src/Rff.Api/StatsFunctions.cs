using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;

namespace Rff.Api;

/// <summary>AFL player stats: which rounds are stored, and loading one.</summary>
public sealed class StatsFunctions(LeagueService league, PlayerStatsService stats, ISignIn signIn)
{
    private readonly Endpoint endpoint = new(league, signIn);

    [Function("StatRounds")]
    public Task<IActionResult> RoundsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/player-stats")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await stats.RoundsAsync(year, user, cancellationToken)));

    [Function("LoadStats")]
    public Task<IActionResult> LoadAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/player-stats/{round:int}")] HttpRequest request, int year, int round, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await stats.LoadAsync(year, round, user, cancellationToken)));
}
