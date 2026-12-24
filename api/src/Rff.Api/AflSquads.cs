using System.Net.Http.Json;
using System.Text.Json;
using Rff.Domain.Players;

namespace Rff.Api;

/// <summary>
/// Reads club lists from the feed behind afl.com.au. It isn't documented and may change without
/// notice, so anything unexpected is an <see cref="UpstreamException"/> and an admin can still paste a list.
/// </summary>
public sealed class AflSquads(HttpClient http) : IAflSquads
{
    /// <summary>The men's premiership.</summary>
    private const int Competition = 1;

    private const string TryPasting = "Try again, or paste the lists instead.";

    public static Uri Feed { get; } = new("https://aflapi.afl.com.au/afl/v2/");

    public async Task<IReadOnlyList<PoolPlayer>> GetAsync(int year, CancellationToken cancellationToken)
    {
        try
        {
            var seasons = await ReadAsync<Seasons>($"competitions/{Competition}/compseasons?pageSize=100", cancellationToken);
            var season = seasons.CompSeasons.FirstOrDefault(s => s.Name.StartsWith($"{year} ", StringComparison.Ordinal))
                ?? throw new UpstreamException($"The AFL has no {year} season yet. {TryPasting}");
            var teams = await ReadAsync<Teams>($"teams?pageSize=100&compSeasonId={season.Id}", cancellationToken);
            var clubs = teams.Items.Where(t => t.TeamType == "MEN").ToList();
            var missing = AflImport.Clubs.Keys.Except(clubs.Select(Code)).ToList();
            if (missing.Count > 0)
            {
                throw new UpstreamException($"The AFL's {year} lists are missing {string.Join(", ", missing.Select(c => AflImport.Clubs[c]))}. {TryPasting}");
            }

            var squads = await Task.WhenAll(clubs.Select(t => SquadAsync(t, season.Id, year, cancellationToken)));
            return [.. squads.SelectMany(s => s)];
        }
        catch (Exception e) when (e is HttpRequestException or JsonException || (e is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new UpstreamException($"Couldn't read the AFL's club lists. {TryPasting}", e);
        }
    }

    private async Task<IEnumerable<PoolPlayer>> SquadAsync(Team team, int season, int year, CancellationToken cancellationToken)
    {
        var club = Code(team);
        var players = (await ReadAsync<SquadAnswer>($"squads?teamId={team.Id}&compSeasonId={season}", cancellationToken)).Squad?.Players ?? [];

        // An import replaces the whole pool, so a club without players would lose the ones it has.
        return players.Count == 0
            ? throw new UpstreamException($"The AFL has no {year} players for {AflImport.Clubs[club]}. {TryPasting}")
            : players.Select(p => new PoolPlayer($"{p.Player.FirstName.Trim()} {p.Player.Surname.Trim()}", club) { AflId = p.Player.Id });
    }

    private static string Code(Team team) =>
        AflImport.ClubCode(team.Abbreviation) ?? throw new UpstreamException($"The AFL lists a club RFF doesn't know: {team.Abbreviation}. {TryPasting}");

    private async Task<T> ReadAsync<T>(string path, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);

        // The feed answers 403 to a request that doesn't name its client, and .NET names none.
        request.Headers.UserAgent.ParseAdd("dotnet-httpclient/1.0");
        using var response = await http.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken) ?? throw new JsonException("Empty answer.");
    }

    /// <summary>Strict, so a feed that changed shape is an error rather than a list of blanks.</summary>
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    private sealed record Seasons(IReadOnlyList<CompSeason> CompSeasons);

    private sealed record CompSeason(int Id, string Name);

    private sealed record Teams([property: System.Text.Json.Serialization.JsonPropertyName("teams")] IReadOnlyList<Team> Items);

    private sealed record Team(int Id, string Abbreviation, string? TeamType = null);

    private sealed record SquadAnswer(Squad? Squad = null);

    private sealed record Squad(IReadOnlyList<SquadPlayer> Players);

    private sealed record SquadPlayer(Person Player);

    private sealed record Person(int Id, string FirstName, string Surname);
}
