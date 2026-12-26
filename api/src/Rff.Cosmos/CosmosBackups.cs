using Microsoft.Azure.Cosmos;

namespace Rff.Cosmos;

/// <summary>Copies the league out of Cosmos DB, or into it.</summary>
public sealed class CosmosBackups(Container league) : ILeagueBackups
{
    /// <summary>The most a transaction takes.</summary>
    private const int MostInBatch = 100;

    private readonly CosmosSeasonStore store = new(league);

    public async Task<LeagueBackup> ReadAsync(CancellationToken cancellationToken)
    {
        var seasons = new List<Season>();
        foreach (var year in await store.YearsAsync(cancellationToken))
        {
            seasons.Add((await store.GetAsync(year, cancellationToken))!.Season);
        }

        var people = await league.FindAsync<PeopleItem>(PeopleItem.OnlyId, Pk.League, cancellationToken);
        var jottings = await league.QueryAsync<JottingsItem>(Pk.Jottings, "SELECT * FROM c", cancellationToken);
        var visitors = await league.QueryAsync<VisitorItem>(Pk.Visitors, "SELECT * FROM c", cancellationToken);
        using var stats = new CosmosPlayerStats(league);
        var rounds = new List<StatsBackup>();
        foreach (var year in await StatYearsAsync(cancellationToken))
        {
            foreach (var round in await stats.RoundsAsync(year, cancellationToken))
            {
                rounds.Add(new(year, round, await stats.GamesAsync(year, round.Round, cancellationToken)));
            }
        }

        return new(
            seasons,
            [.. (people?.Item.People ?? []).Select(p => new PersonBackup(p.Id, p.Name, p.Email))],
            [.. jottings.Select(j => new JottingsBackup(j.Year, j.CoachId, j.Jottings))],
            [.. visitors.Select(v => new VisitorBackup(v.Email, v.LastSeen, v.Visits))],
            rounds);
    }

    public async Task RestoreAsync(LeagueBackup backup, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(backup);
        if ((await IdsAsync(cancellationToken)).Count > 0)
        {
            throw new ConflictException("There's already a league in that Cosmos DB container.");
        }

        foreach (var season in backup.Seasons)
        {
            await store.AddAsync(season, cancellationToken);
        }

        // Everyone, as they were: a season only names those in it.
        await UpsertAsync(PeopleItem.Of([.. backup.People.Select(p => new Person(p.Id, p.Name, p.Email))]), Pk.League);
        foreach (var j in backup.Jottings.Where(j => j.Jottings.Count > 0))
        {
            await UpsertAsync(new JottingsItem(JottingsItem.IdOf(j.Year, j.CoachId), Pk.Jottings, j.Year, j.CoachId, j.Jottings), Pk.Jottings);
        }

        foreach (var v in backup.Visitors)
        {
            await UpsertAsync(new VisitorItem(VisitorItem.IdOf(v.Email), Pk.Visitors, v.Email, v.LastSeen, v.Visits), Pk.Visitors);
        }

        using var stats = new CosmosPlayerStats(league);
        foreach (var s in backup.Stats)
        {
            await stats.SaveAsync(s.Year, s.Round, s.Games, cancellationToken);
        }

        Task UpsertAsync<T>(T item, string pk) => league.UpsertItemAsync(item, new PartitionKey(pk), new ItemRequestOptions { EnableContentResponseOnWrite = false }, cancellationToken);
    }

    public async Task EmptyAsync(CancellationToken cancellationToken)
    {
        foreach (var partition in (await IdsAsync(cancellationToken)).GroupBy(i => i.Pk))
        {
            foreach (var some in partition.Chunk(MostInBatch))
            {
                var batch = some.Aggregate(league.CreateTransactionalBatch(new PartitionKey(partition.Key)), (all, item) => all.DeleteItem(item.Id));
                using var gone = await batch.ExecuteAsync(cancellationToken);
                if (!gone.IsSuccessStatusCode)
                {
                    throw gone.Failure();
                }
            }
        }
    }

    private async Task<IEnumerable<int>> StatYearsAsync(CancellationToken cancellationToken) =>
        (await IdsAsync(cancellationToken)).Where(i => i.Id == StatsIndexItem.OnlyId)
            .Select(i => int.Parse(i.Pk.Split('-')[1], System.Globalization.CultureInfo.InvariantCulture)).Order();

    private async Task<List<ItemKey>> IdsAsync(CancellationToken cancellationToken)
    {
        var found = new List<ItemKey>();
        using var pages = league.GetItemQueryIterator<ItemKey>("SELECT c.id, c.pk FROM c");
        while (pages.HasMoreResults)
        {
            found.AddRange(await pages.ReadNextAsync(cancellationToken));
        }

        return found;
    }

    private sealed record ItemKey(string Id, string Pk);
}
