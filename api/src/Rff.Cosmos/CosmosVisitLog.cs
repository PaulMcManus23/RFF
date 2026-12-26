using System.Net;
using Microsoft.Azure.Cosmos;
using Microsoft.Extensions.Logging;

namespace Rff.Cosmos;

/// <summary>Keeps visits in Cosmos DB: one item for each sign-in, whatever its case.</summary>
public sealed partial class CosmosVisitLog(Container league, ILogger<CosmosVisitLog> logger) : IVisitLog
{
    public async Task RecordAsync(string email, bool linked, DateTimeOffset at, CancellationToken cancellationToken)
    {
        try
        {
            if (!string.IsNullOrWhiteSpace(email) && (linked || await HasRoomAsync(email, at, cancellationToken)))
            {
                var id = VisitorItem.IdOf(email);
                await league.ChangeAsync<VisitorItem>(id, Pk.Visitors, before => After(before, id, email.Trim(), at), cancellationToken);
            }
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            RecordFailed(logger, e);
        }
    }

    public async Task<IReadOnlyList<Visitor>> ListAsync(CancellationToken cancellationToken)
    {
        var linked = await LinkedAsync(cancellationToken);
        return [.. (await AllAsync(cancellationToken)).Select(v => new Visitor(v.Email, v.LastSeen, v.Visits, linked.Contains(v.Email)))];
    }

    private static VisitorItem After(VisitorItem? before, string id, string email, DateTimeOffset at) => before is null
        ? new(id, Pk.Visitors, email, at, 1)
        : before with { LastSeen = at, Visits = before.Visits + (at - before.LastSeen >= VisitRules.SameVisit ? 1 : 0) };

    /// <summary>Whether to note a sign-in without a coach: one we know, or one there's room for once the old ones have gone.</summary>
    private async Task<bool> HasRoomAsync(string email, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var all = await AllAsync(cancellationToken);
        if (all.Any(v => v.Id == VisitorItem.IdOf(email)))
        {
            return true;
        }

        var linked = await LinkedAsync(cancellationToken);
        var strangers = all.Where(v => !linked.Contains(v.Email)).ToLookup(v => v.LastSeen < at - VisitRules.KeepUnlinked);
        foreach (var old in strangers[true])
        {
            using var gone = await league.DeleteItemStreamAsync(old.Id, new PartitionKey(Pk.Visitors), cancellationToken: cancellationToken);
            if (gone.StatusCode != HttpStatusCode.NotFound)
            {
                gone.EnsureSuccessStatusCode();
            }
        }

        return strangers[false].Count() < VisitRules.MaxUnlinked;
    }

    private Task<List<VisitorItem>> AllAsync(CancellationToken cancellationToken) =>
        league.QueryAsync<VisitorItem>(Pk.Visitors, "SELECT * FROM c", cancellationToken);

    private async Task<HashSet<string>> LinkedAsync(CancellationToken cancellationToken) =>
        await league.FindAsync<PeopleItem>(PeopleItem.OnlyId, Pk.League, cancellationToken) is { } people
            ? new(people.Item.People.Select(p => p.Email).OfType<string>(), StringComparer.OrdinalIgnoreCase)
            : [];

    // No email in the message: logs go to Application Insights.
    [LoggerMessage(Level = LogLevel.Warning, Message = "Couldn't note a visit.")]
    private static partial void RecordFailed(ILogger logger, Exception exception);
}
