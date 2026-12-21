using System.Net.Http.Json;
using System.Text.Json;
using Rff.Domain.Commands;
using Rff.Domain.Fixtures;
using Rff.Domain.Players;
using Rff.Domain.Serialization;

namespace Rff.Mcp;

/// <summary>
/// What went wrong talking to RFF, in words for Claude: as an <see cref="ModelContextProtocol.McpException"/>
/// its message reaches the client (other exceptions show only "an error occurred").
/// </summary>
public sealed class RffApiException(int status, string message) : ModelContextProtocol.McpException(message)
{
    public int Status { get; } = status;
}

/// <summary>What importing an AFL list would change, as the API works it out.</summary>
public sealed record PlayerPreview(ImportDiff Diff, IReadOnlyList<ImportError> Errors, IReadOnlyList<PoolPlayer> Rows);

/// <summary>
/// Calls the RFF API's agent endpoints (<c>/api/agent/*</c>) with the API token. The API checks
/// every rule and stamps the activity log with the assistant's name.
/// </summary>
public sealed class RffApi(HttpClient http)
{
    public const string TokenHeader = "x-rff-agent-token";

    public async Task<IReadOnlyList<int>> SeasonsAsync(CancellationToken cancellationToken) =>
        await SendAsync<List<int>>(HttpMethod.Get, "seasons", null, cancellationToken);

    public Task<Season> SeasonAsync(int year, CancellationToken cancellationToken) =>
        SendAsync<Season>(HttpMethod.Get, $"seasons/{year}", null, cancellationToken);

    public Task<Season> SaveScoresAsync(int year, int round, IReadOnlyList<ScoreEdit> edits, CancellationToken cancellationToken) =>
        SendAsync<Season>(HttpMethod.Put, $"seasons/{year}/rounds/{round}/scores", JsonContent.Create(edits, options: SeasonJson.Options), cancellationToken);

    public Task<Season> SetLockoutsAsync(int year, IReadOnlyList<Lockout> lockouts, CancellationToken cancellationToken) =>
        SendAsync<Season>(HttpMethod.Put, $"seasons/{year}/lockouts", JsonContent.Create(new SetLockouts(lockouts), options: SeasonJson.Options), cancellationToken);

    public Task<PlayerPreview> PreviewPlayersAsync(int year, string text, CancellationToken cancellationToken) =>
        SendAsync<PlayerPreview>(HttpMethod.Post, $"seasons/{year}/players/preview", new StringContent(text), cancellationToken);

    public Task<Season> ImportPlayersAsync(int year, IReadOnlyList<PoolPlayer> rows, CancellationToken cancellationToken) =>
        SendAsync<Season>(HttpMethod.Put, $"seasons/{year}/players", JsonContent.Create(new ImportPlayers(rows), options: SeasonJson.Options), cancellationToken);

    private async Task<T> SendAsync<T>(HttpMethod method, string path, HttpContent? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, $"api/agent/{path}") { Content = body };
        HttpResponseMessage response;
        try
        {
            response = await http.SendAsync(request, cancellationToken);
        }
        catch (Exception e) when (e is System.Net.Http.HttpRequestException || (e is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new RffApiException(0, $"Couldn't reach RFF at {http.BaseAddress}: {e.Message} Check RFF_API_URL, or try again (the database may be waking up).");
        }

        using var _ = response;
        if (response.StatusCode == System.Net.HttpStatusCode.Unauthorized)
        {
            throw new RffApiException(401, "RFF refused the API token. Check RFF_AGENT_TOKEN, and that its hash is configured on the site.");
        }

        if (!response.IsSuccessStatusCode)
        {
            var problem = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new RffApiException((int)response.StatusCode, ErrorOf(problem) ?? $"The RFF API answered {(int)response.StatusCode} {response.ReasonPhrase}.");
        }

        return await response.Content.ReadFromJsonAsync<T>(SeasonJson.Options, cancellationToken)
            ?? throw new RffApiException((int)response.StatusCode, "The RFF API sent an empty answer.");
    }

    private static string? ErrorOf(string body)
    {
        try
        {
            return JsonDocument.Parse(body).RootElement.TryGetProperty("error", out var error) ? error.GetString() : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
