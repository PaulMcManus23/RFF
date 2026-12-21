using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Rff.Api;

/// <summary>The shape every endpoint shares: find the caller, do the work, map errors to statuses.</summary>
public sealed class Endpoint(LeagueService league, ISignIn signIn)
{
    public LeagueService League => league;

    public Task<IActionResult> HandleAsync(HttpRequest request, Func<LeagueUser, Task<IActionResult>> work) =>
        ApiResults.HandleAsync(() => work(signIn.UserOf(request) ?? throw new UnauthorizedException("Sign in first.")));

    /// <summary>Reads the body as <typeparamref name="TBody"/>, runs the command it makes, and returns the season.</summary>
    public Task<IActionResult> RunAsync<TBody>(HttpRequest request, int year, Func<TBody, ISeasonCommand> command, CancellationToken cancellationToken) =>
        HandleAsync(request, async user =>
        {
            var body = await ApiResults.BodyAsync<TBody>(request, cancellationToken);
            return ApiResults.Json(await league.RunAsync(year, user, command(body), cancellationToken));
        });

    public Task<IActionResult> SeasonAsync(HttpRequest request, int year, CancellationToken cancellationToken) =>
        HandleAsync(request, async user => ApiResults.Json(await league.GetSeasonAsync(year, user, cancellationToken)));

    public Task<IActionResult> YearsAsync(HttpRequest request, CancellationToken cancellationToken) =>
        HandleAsync(request, async user => ApiResults.Json(await league.YearsAsync(user, cancellationToken)));

    public Task<IActionResult> SeasonsAsync(HttpRequest request, CancellationToken cancellationToken) =>
        HandleAsync(request, async user => ApiResults.Json(await league.SeasonsAsync(user, cancellationToken)));

    public Task<IActionResult> PreviewPlayersAsync(HttpRequest request, int year, CancellationToken cancellationToken) =>
        HandleAsync(request, async user =>
        {
            using var reader = new StreamReader(request.Body);
            var text = await reader.ReadToEndAsync(cancellationToken);
            return ApiResults.Json(await league.PreviewImportAsync(year, user, text, cancellationToken));
        });
}
