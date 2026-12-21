using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Rff.Domain.Commands;
using Rff.Domain.Fixtures;
using Rff.Domain.Players;

namespace Rff.Api;

/// <summary>
/// What an assistant may do with an API token: read seasons, enter scores, set lockout times and keep
/// the AFL player list up to date. Static Web Apps lets these routes through without a sign-in
/// (staticwebapp.config.json), so they accept nothing but a valid token.
/// </summary>
public sealed class AgentFunctions(LeagueService league, AgentTokenSignIn signIn)
{
    private readonly Endpoint endpoint = new(league, signIn);

    [Function("AgentSeasons")]
    public Task<IActionResult> SeasonsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "agent/seasons")] HttpRequest request, CancellationToken cancellationToken) =>
        endpoint.YearsAsync(request, cancellationToken);

    [Function("AgentSeason")]
    public Task<IActionResult> SeasonAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "agent/seasons/{year:int}")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.SeasonAsync(request, year, cancellationToken);

    [Function("AgentSaveScores")]
    public Task<IActionResult> SaveScoresAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "agent/seasons/{year:int}/rounds/{round:int}/scores")] HttpRequest request, int year, int round, CancellationToken cancellationToken) =>
        endpoint.RunAsync<List<ScoreEdit>>(request, year, edits => new SaveScores(round, edits), cancellationToken);

    [Function("AgentSetLockouts")]
    public Task<IActionResult> SetLockoutsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "agent/seasons/{year:int}/lockouts")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.RunAsync<SetLockouts>(request, year, lockouts => lockouts, cancellationToken);

    [Function("AgentPreviewPlayers")]
    public Task<IActionResult> PreviewPlayersAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "agent/seasons/{year:int}/players/preview")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.PreviewPlayersAsync(request, year, cancellationToken);

    [Function("AgentImportPlayers")]
    public Task<IActionResult> ImportPlayersAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "agent/seasons/{year:int}/players")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.RunAsync<ImportPlayers>(request, year, import => import, cancellationToken);
}
