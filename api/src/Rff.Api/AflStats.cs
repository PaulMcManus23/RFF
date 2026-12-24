using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using Rff.Domain.Players;

namespace Rff.Api;

/// <summary>
/// Player stats from the AFL's feed, as its own match pages read them: with the token it gives every
/// visitor. Only finished matches count, so a round fetched part way through holds no half-played games.
/// The AFL's finals are left out: the league's season is over by then.
/// </summary>
public sealed partial class AflStats(AflFeed feed) : IAflStats
{
    private const string Over = "CONCLUDED";

    private static readonly Uri Stats = new("https://api.afl.com.au/cfs/afl/");

    /// <summary>Each season's players by the id match stats use. Kept, since it takes 20 calls to read.</summary>
    private readonly ConcurrentDictionary<int, IReadOnlyDictionary<string, AflPerson>> people = new();

    public async Task<IReadOnlyList<AflRound>> RoundsAsync(int year, CancellationToken cancellationToken) =>
        [.. (await MatchesAsync(year, cancellationToken)).GroupBy(m => m.Round.RoundNumber).OrderBy(r => r.Key).Select(Summary)];

    public async Task<AflRoundStats> RoundAsync(int year, int round, CancellationToken cancellationToken)
    {
        var matches = (await MatchesAsync(year, cancellationToken)).Where(m => m.Round.RoundNumber == round).ToList();
        if (matches.Count == 0)
        {
            throw new NotFoundException($"The AFL has no round {round} in {year}.");
        }

        var summary = Summary(matches);
        if (summary.Finished == 0)
        {
            return new(summary, []);
        }

        var token = (await feed.SendAsync<Token>(() => new HttpRequestMessage(HttpMethod.Post, new Uri(Stats, "WMCTok")), cancellationToken)).Value;
        var lines = (await Task.WhenAll(matches.Where(m => m.Status == Over).Select(async m => (await LinesAsync(m, token, cancellationToken)).Select(l => (m.ProviderId, Line: l))))).SelectMany(l => l).ToList();
        var known = await PeopleAsync(year, [.. lines.Select(l => l.Line)], cancellationToken);
        return new(summary, [.. lines.Select(l => Game(l.ProviderId, l.Line, known))]);
    }

    private async Task<IReadOnlyList<Match>> MatchesAsync(int year, CancellationToken cancellationToken)
    {
        var season = await feed.SeasonIdAsync(year, cancellationToken);
        return (await feed.GetAsync<Matches>($"matches?competitionId={AflFeed.Competition}&compSeasonId={season}&pageSize=400", cancellationToken)).Items
            .Where(m => HomeAndAway().IsMatch(m.Round.Name)).ToList();
    }

    private async Task<IEnumerable<Line>> LinesAsync(Match match, string token, CancellationToken cancellationToken)
    {
        var answer = await feed.SendAsync<MatchStats>(
            () => new HttpRequestMessage(HttpMethod.Get, new Uri(Stats, $"playerStats/match/{Uri.EscapeDataString(match.ProviderId)}")) { Headers = { { "x-media-mis-token", token } } },
            cancellationToken);
        return answer.HomeTeamPlayerStats.Count == 0 || answer.AwayTeamPlayerStats.Count == 0
            ? throw new UpstreamException($"The AFL has no player stats yet for a finished match in {match.Round.Name}. Try again later.")
            : answer.HomeTeamPlayerStats.Concat(answer.AwayTeamPlayerStats);
    }

    /// <summary>Who's who. Clubs add players during a season, so someone unknown means reading the lists again.</summary>
    private async Task<IReadOnlyDictionary<string, AflPerson>> PeopleAsync(int year, IReadOnlyList<Line> lines, CancellationToken cancellationToken)
    {
        if (people.TryGetValue(year, out var known) && lines.All(l => known.ContainsKey(l.PlayerId)))
        {
            return known;
        }

        return people[year] = (await feed.PlayersAsync(year, cancellationToken)).ToDictionary(p => p.ProviderId);
    }

    private static PlayerGame Game(string match, Line line, IReadOnlyDictionary<string, AflPerson> known)
    {
        var person = known.GetValueOrDefault(line.PlayerId)
            ?? throw new UpstreamException($"The AFL has stats for a player who isn't on its club lists ({line.PlayerId}).");
        var s = line.PlayerStats.Stats;
        return new(match, person.Id, person.Name, person.Club, (int)s.Goals, (int)s.Behinds, (int)s.Disposals, (int)s.Tackles, (int)s.Hitouts, (int)s.Marks);
    }

    private static AflRound Summary(IEnumerable<Match> matches)
    {
        var all = matches.ToList();
        return new(all[0].Round.RoundNumber, all[0].Round.Name, all.Count, all.Count(m => m.Status == Over));
    }

    // Finals rounds have names (Semi Finals). The feed's own finals label is missing before 2026.
    [GeneratedRegex(@"^(Opening Round|Round \d+)$")]
    private static partial Regex HomeAndAway();

    private sealed record Token([property: System.Text.Json.Serialization.JsonPropertyName("token")] string Value);

    private sealed record Matches([property: System.Text.Json.Serialization.JsonPropertyName("matches")] IReadOnlyList<Match> Items);

    private sealed record Match(string ProviderId, string Status, RoundName Round);

    private sealed record RoundName(int RoundNumber, string Name);

    private sealed record MatchStats(IReadOnlyList<Line> HomeTeamPlayerStats, IReadOnlyList<Line> AwayTeamPlayerStats);

    private sealed record Line(LinePlayer Player, LineStats PlayerStats)
    {
        public string PlayerId => Player.Player.Player.PlayerId;
    }

    // The feed nests the player three deep.
    private sealed record LinePlayer(LinePlayerInner Player);

    private sealed record LinePlayerInner(LinePerson Player);

    private sealed record LinePerson(string PlayerId);

    private sealed record LineStats(StatLine Stats);

    // Whole numbers, sent as 17.0.
    private sealed record StatLine(decimal Goals, decimal Behinds, decimal Disposals, decimal Tackles, decimal Hitouts, decimal Marks);
}
