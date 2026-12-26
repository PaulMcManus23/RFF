using System.Net;
using Microsoft.Azure.Cosmos;

namespace Rff.Cosmos;

internal static class ContainerExtensions
{
    /// <summary>How often a change to one item is tried when others keep saving it first.</summary>
    private const int MostTries = 10;

    /// <summary>For a write whose result nobody reads.</summary>
    public static readonly TransactionalBatchItemRequestOptions Quiet = new() { EnableContentResponseOnWrite = false };

    /// <summary>Writes only while nobody has changed the item since it was read.</summary>
    public static TransactionalBatchItemRequestOptions IfStill(string etag) => new() { IfMatchEtag = etag, EnableContentResponseOnWrite = false };

    /// <summary>One item and its etag, or null when it isn't there.</summary>
    public static async Task<(T Item, string ETag)?> FindAsync<T>(this Container container, string id, string pk, CancellationToken cancellationToken)
    {
        try
        {
            var read = await container.ReadItemAsync<T>(id, new PartitionKey(pk), cancellationToken: cancellationToken);
            return (read.Resource, read.ETag);
        }
        catch (CosmosException e) when (e.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    /// <summary>
    /// Changes one item on what's stored now. When someone else saves it in between, the change is made
    /// again on theirs, so neither is lost. What <paramref name="also"/> adds is saved with it or not at all.
    /// </summary>
    public static async Task ChangeAsync<T>(this Container container, string id, string pk, Func<T?, T> change, CancellationToken cancellationToken, Action<TransactionalBatch>? also = null)
        where T : class
    {
        for (var attempt = 1; ; attempt++)
        {
            var before = await container.FindAsync<T>(id, pk, cancellationToken);
            var after = change(before?.Item);
            var batch = container.CreateTransactionalBatch(new PartitionKey(pk));
            _ = before is { } known ? batch.ReplaceItem(id, after, IfStill(known.ETag)) : batch.CreateItem(after, Quiet);
            also?.Invoke(batch);
            using var saved = await batch.ExecuteAsync(cancellationToken);
            if (saved.IsSuccessStatusCode)
            {
                return;
            }

            if (attempt >= MostTries || !SavedFirst(saved.Culprit().Status))
            {
                throw saved.Failure();
            }

            await Task.Delay(TimeSpan.FromMilliseconds(Random.Shared.Next(5, 20) * attempt), cancellationToken);
        }
    }

    /// <summary>Every item a query finds in one partition.</summary>
    public static async Task<List<T>> QueryAsync<T>(this Container container, string pk, string query, CancellationToken cancellationToken)
    {
        var found = new List<T>();
        using var pages = container.GetItemQueryIterator<T>(query, requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(pk) });
        while (pages.HasMoreResults)
        {
            found.AddRange(await pages.ReadNextAsync(cancellationToken));
        }

        return found;
    }

    /// <summary>Someone else changed, added or removed it since it was read.</summary>
    public static bool SavedFirst(HttpStatusCode status) =>
        status is HttpStatusCode.PreconditionFailed or HttpStatusCode.Conflict or HttpStatusCode.NotFound;

    /// <summary>What went wrong with a batch, as the SDK reports it for single items.</summary>
    public static CosmosException Failure(this TransactionalBatchResponse response) =>
        new(response.ErrorMessage ?? "The batch failed.", response.StatusCode, 0, response.ActivityId, response.RequestCharge);

    /// <summary>The status of the operation that failed a batch. The others say 424 (failed dependency).</summary>
    public static (int Index, HttpStatusCode Status) Culprit(this TransactionalBatchResponse response)
    {
        for (var i = 0; i < response.Count; i++)
        {
            if (!response[i].IsSuccessStatusCode && response[i].StatusCode != HttpStatusCode.FailedDependency)
            {
                return (i, response[i].StatusCode);
            }
        }

        return (-1, response.StatusCode);
    }
}
