using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Rff.Domain.Players;

namespace Rff.Api;

/// <summary>A player on a club's list: <paramref name="Id"/> is on their profile's address, <paramref name="ProviderId"/> is in match stats.</summary>
public sealed record AflPerson(int Id, string ProviderId, string Name, string Club);

/// <summary>
/// The feed behind afl.com.au. It isn't documented and may change without notice, so anything
/// unexpected is an <see cref="UpstreamException"/>.
/// </summary>
public sealed class AflFeed(HttpClient http)
{
    /// <summary>The men's premiership.</summary>
    public const int Competition = 1;

    private static readonly Uri Address = new("https://aflapi.afl.com.au/afl/v2/");

    public async Task<int> SeasonIdAsync(int year, CancellationToken cancellationToken)
    {
        var seasons = await GetAsync<Seasons>($"competitions/{Competition}/compseasons?pageSize=100", cancellationToken);
        return seasons.CompSeasons.FirstOrDefault(s => s.Name.StartsWith($"{year} ", StringComparison.Ordinal))?.Id
            ?? throw new UpstreamException($"The AFL has no {year} season yet.");
    }

    /// <summary>Every club's players. A list with a club missing is refused.</summary>
    public async Task<IReadOnlyList<AflPerson>> PlayersAsync(int year, CancellationToken cancellationToken)
    {
        var season = await SeasonIdAsync(year, cancellationToken);
        var teams = await GetAsync<Teams>($"teams?pageSize=100&compSeasonId={season}", cancellationToken);
        var clubs = teams.Items.Where(t => t.TeamType == "MEN").ToList();
        var missing = AflImport.Clubs.Keys.Except(clubs.Select(t => ClubCode(t.Abbreviation))).ToList();
        if (missing.Count > 0)
        {
            throw new UpstreamException($"The AFL's {year} lists are missing {string.Join(", ", missing.Select(c => AflImport.Clubs[c]))}.");
        }

        var squads = await Task.WhenAll(clubs.Select(t => SquadAsync(t, season, year, cancellationToken)));
        return [.. squads.SelectMany(s => s)];
    }

    public Task<T> GetAsync<T>(string path, CancellationToken cancellationToken) =>
        SendAsync<T>(() => new HttpRequestMessage(HttpMethod.Get, new Uri(Address, path)), cancellationToken);

    /// <summary>Sends a request and reads the JSON answer.</summary>
    /// <exception cref="UpstreamException">No answer, a refusal, or JSON of another shape.</exception>
    public async Task<T> SendAsync<T>(Func<HttpRequestMessage> make, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(make);
        try
        {
            using var request = make();

            // The feed answers 403 to a request that doesn't name its client, and .NET names none.
            request.Headers.UserAgent.ParseAdd("dotnet-httpclient/1.0");
            using var response = await http.SendAsync(request, cancellationToken);
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken) ?? throw new JsonException("Empty answer.");
        }
        catch (Exception e) when (e is HttpRequestException or JsonException || (e is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new UpstreamException("Couldn't read the AFL's data.", e);
        }
    }

    public static string ClubCode(string abbreviation) =>
        AflImport.ClubCode(abbreviation) ?? throw new UpstreamException($"The AFL lists a club RFF doesn't know: {abbreviation}.");

    private async Task<IEnumerable<AflPerson>> SquadAsync(Team team, int season, int year, CancellationToken cancellationToken)
    {
        var club = ClubCode(team.Abbreviation);
        var players = (await GetAsync<SquadAnswer>($"squads?teamId={team.Id}&compSeasonId={season}", cancellationToken)).Squad?.Players ?? [];

        // An import replaces the whole pool, so a club without players would lose the ones it has.
        return players.Count == 0
            ? throw new UpstreamException($"The AFL has no {year} players for {AflImport.Clubs[club]}.")
            : players.Select(p => new AflPerson(p.Player.Id, p.Player.ProviderId, $"{p.Player.FirstName.Trim()} {p.Player.Surname.Trim()}", club));
    }

    /// <summary>Strict, so a feed that changed shape is an error rather than a list of blanks.</summary>
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    private sealed record Seasons(IReadOnlyList<CompSeason> CompSeasons);

    private sealed record CompSeason(int Id, string Name);

    private sealed record Teams([property: JsonPropertyName("teams")] IReadOnlyList<Team> Items);

    private sealed record Team(int Id, string Abbreviation, string? TeamType = null);

    private sealed record SquadAnswer(Squad? Squad = null);

    private sealed record Squad(IReadOnlyList<SquadPlayer> Players);

    private sealed record SquadPlayer(Person Player);

    private sealed record Person(int Id, string ProviderId, string FirstName, string Surname);
}
