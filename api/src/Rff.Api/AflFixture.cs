namespace Rff.Api;

/// <summary>Reads byes from the AFL's feed, which lists the clubs with none of a round's games.</summary>
public sealed class AflFixture(AflFeed feed) : IAflFixture
{
    public async Task<IReadOnlyDictionary<int, IReadOnlyList<string>>> ByesAsync(int year, CancellationToken cancellationToken)
    {
        var season = await feed.SeasonIdAsync(year, cancellationToken);
        var answer = await feed.GetAsync<Answer>($"compseasons/{season}/rounds?pageSize=100", cancellationToken);
        var byes = new Dictionary<int, IReadOnlyList<string>>();
        foreach (var round in answer.Rounds.Where(r => r.Byes.Count > 0))
        {
            byes[round.RoundNumber] = [.. round.Byes.Select(c => AflFeed.ClubCode(c.Abbreviation))];
        }

        // Every season has byes, so none at all means the AFL hasn't announced them, not that everyone plays.
        return byes.Count == 0 ? throw new UpstreamException($"The AFL hasn't said who has a bye in {year} yet.") : byes;
    }

    private sealed record Answer(IReadOnlyList<AflRoundByes> Rounds);

    private sealed record AflRoundByes(int RoundNumber, IReadOnlyList<Club> Byes);

    private sealed record Club(string Abbreviation);
}
