using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;

namespace Rff.Api;

/// <summary>AFL player stats: which rounds are stored, loading and reading one, and players' form.</summary>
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

    [Function("RoundGames")]
    public Task<IActionResult> GamesAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/player-stats/{round:int}")] HttpRequest request, int year, int round, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await stats.GamesAsync(year, round, user, cancellationToken)));

    [Function("PlayerForm")]
    public Task<IActionResult> FormAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/player-form")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await stats.FormAsync(year, user, cancellationToken)));

    [Function("PlayerSeason")]
    public Task<IActionResult> PlayerSeasonAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/player-form/{aflId:int}")] HttpRequest request, int year, int aflId, CancellationToken cancellationToken) =>
        endpoint.HandleAsync(request, async user => ApiResults.Json(await stats.PlayerSeasonAsync(year, aflId, user, cancellationToken)));
}
