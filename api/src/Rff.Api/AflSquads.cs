namespace Rff.Api;

/// <summary>Club lists from the AFL's feed. When it fails an admin can still paste a list, so errors say so.</summary>
public sealed class AflSquads(AflFeed feed) : IAflSquads
{
    public async Task<IReadOnlyList<PoolPlayer>> GetAsync(int year, CancellationToken cancellationToken)
    {
        try
        {
            return [.. (await feed.PlayersAsync(year, cancellationToken)).Select(p => new PoolPlayer(p.Name, p.Club) { AflId = p.Id })];
        }
        catch (UpstreamException e)
        {
            throw new UpstreamException($"{e.Message} Try again, or paste the lists instead.", e);
        }
    }
}
