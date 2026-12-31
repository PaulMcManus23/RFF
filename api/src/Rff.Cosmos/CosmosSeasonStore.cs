using System.Net;
using Microsoft.Azure.Cosmos;
using Rff.Domain.Commands;
using static Rff.Cosmos.ContainerExtensions;

namespace Rff.Cosmos;

/// <summary>
/// Keeps seasons in Cosmos DB: a small item each save rewrites, and one for each big part, written only
/// when a command replaced it (commands return new records for what they change and keep the rest).
/// Reads and saves are transactions. The season item's etag catches anyone who saved the season first,
/// and the people item's anyone who changed a sign-in from another season.
/// </summary>
public sealed class CosmosSeasonStore(Container league) : ISeasonStore
{
    private const string Conflict = "Someone else is changing this season too. Try again.";

    private const int MostTries = 10;

    private static readonly PartitionKey Partition = new(Pk.League);

    public async Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken) =>
        [.. (await league.QueryAsync<int>(Pk.League, $"SELECT VALUE c.year FROM c WHERE c.type = '{SeasonItem.Kind}'", cancellationToken)).Order()];

    public async Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken)
    {
        var seasons = await league.QueryAsync<SeasonItem>(Pk.League, $"SELECT * FROM c WHERE c.type = '{SeasonItem.Kind}'", cancellationToken);
        var people = await PeopleAsync(cancellationToken);
        return [.. seasons.OrderBy(s => s.Year).Select(s => new SeasonHead(s.Year, s.Status, WithEmails(s.Coaches, people.List)))];
    }

    public async Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken) =>
        !string.IsNullOrWhiteSpace(email) && (await PeopleAsync(cancellationToken)).List.Any(p => LeagueAccess.SameEmail(p.Email, email));

    public async Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken)
    {
        using var read = await league.CreateTransactionalBatch(Partition)
            .ReadItem(SeasonItem.IdOf(year))
            .ReadItem(Parts.Rounds(year))
            .ReadItem(Parts.Lists(year))
            .ReadItem(Parts.Players(year))
            .ReadItem(Parts.Log(year))
            .ReadItem(PeopleItem.OnlyId)
            .ExecuteAsync(cancellationToken);
        if (!read.IsSuccessStatusCode)
        {
            return read.Culprit() is (0, HttpStatusCode.NotFound) ? null : throw read.Failure();
        }

        var item = read.GetOperationResultAtIndex<SeasonItem>(0);
        var people = read.GetOperationResultAtIndex<PeopleItem>(5);
        T Part<T>(int index) => read.GetOperationResultAtIndex<PartItem<T>>(index).Resource.Value;
        var season = new Season(
            item.Resource.Year,
            item.Resource.Status,
            item.Resource.LockedRounds,
            item.Resource.Settings,
            WithEmails(item.Resource.Coaches, people.Resource.People),
            Part<IReadOnlyList<Round>>(1),
            Part<IReadOnlyDictionary<string, IReadOnlyList<ListEntry>>>(2),
            Part<IReadOnlyList<PoolPlayer>>(3),
            item.Resource.HonourRoll,
            item.Resource.Records,
            Part<IReadOnlyList<AuditEntry>>(4))
        {
            AflByes = item.Resource.AflByes,
            DraftOrderSet = item.Resource.DraftOrderSet,
        };
        return new StoredSeason(season, new Version(item.ETag, people.ETag).ToString());
    }

    public async Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(season);
        for (var attempt = 1; ; attempt++)
        {
            var people = await PeopleAsync(cancellationToken);
            var after = PeopleRules.With(people.List, [], season.Coaches);
            var year = season.Year;
            var batch = league.CreateTransactionalBatch(Partition)
                .CreateItem(SeasonItem.Of(season, DateTimeOffset.UtcNow), Quiet)
                .UpsertItem(Parts.Of(Parts.Rounds(year), season.Rounds), Quiet)
                .UpsertItem(Parts.Of(Parts.Lists(year), season.Lists), Quiet)
                .UpsertItem(Parts.Of(Parts.Players(year), season.Players), Quiet)
                .UpsertItem(Parts.Of(Parts.Log(year), season.Audit), Quiet);
            var item = PeopleItem.Of(after);
            batch = people.ETag is { } etag ? batch.ReplaceItem(item.Id, item, IfStill(etag)) : batch.CreateItem(item, Quiet);

            using var saved = await batch.ExecuteAsync(cancellationToken);
            if (saved.IsSuccessStatusCode)
            {
                return new StoredSeason(season, new Version(saved[0].ETag, saved[5].ETag).ToString());
            }

            switch (saved.Culprit())
            {
                case (0, HttpStatusCode.Conflict):
                    throw new ConflictException($"There's already a {year} season.");
                case (5, var status) when SavedFirst(status) && attempt < MostTries:
                    break;
                default:
                    throw saved.Failure();
            }
        }
    }

    public async Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken) =>
        (await SaveAllAsync([(current, updated)], cancellationToken))[0];

    public async Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        if (changes.Count == 0)
        {
            return [];
        }

        var versions = changes.Select(c => Version.Parse(c.Current.Version)).ToList();
        var people = await ChangedPeopleAsync(changes, versions, cancellationToken);
        var batch = league.CreateTransactionalBatch(Partition);
        var at = DateTimeOffset.UtcNow;
        for (var i = 0; i < changes.Count; i++)
        {
            batch.ReplaceItem(SeasonItem.IdOf(changes[i].Updated.Year), SeasonItem.Of(changes[i].Updated, at), IfStill(versions[i].Season));
        }

        foreach (var (current, updated) in changes)
        {
            var (before, year) = (current.Season, updated.Year);
            Replace(before.Rounds, updated.Rounds, Parts.Rounds(year));
            Replace(before.Lists, updated.Lists, Parts.Lists(year));
            Replace(before.Players, updated.Players, Parts.Players(year));
            Replace(before.Audit, updated.Audit, Parts.Log(year));
        }

        if (people is not null)
        {
            // Last, so its etag is the last result.
            batch.ReplaceItem(PeopleItem.OnlyId, PeopleItem.Of(people), IfStill(versions[0].People));
        }

        using var saved = await batch.ExecuteAsync(cancellationToken);
        if (!saved.IsSuccessStatusCode)
        {
            throw SavedFirst(saved.Culprit().Status) ? new ConflictException(Conflict) : saved.Failure();
        }

        return [.. changes.Select((c, i) => new StoredSeason(
            c.Updated,
            new Version(saved[i].ETag, people is null ? versions[i].People : saved[saved.Count - 1].ETag).ToString()))];

        void Replace<T>(T before, T after, string id)
            where T : class
        {
            if (!ReferenceEquals(before, after))
            {
                batch.UpsertItem(Parts.Of(id, after), Quiet);
            }
        }
    }

    /// <summary>
    /// The league's people once these seasons are saved, or null when that changes nobody. Whoever saves
    /// must have seen the people as they are now: a coach could have been claimed through another season.
    /// </summary>
    private async Task<IReadOnlyList<Person>?> ChangedPeopleAsync(
        IReadOnlyList<(StoredSeason Current, Season Updated)> changes, List<Version> versions, CancellationToken cancellationToken)
    {
        if (changes.All(c => ReferenceEquals(c.Current.Season.Coaches, c.Updated.Coaches)))
        {
            return null;
        }

        var people = await PeopleAsync(cancellationToken);
        if (versions.Any(v => v.People != people.ETag))
        {
            throw new ConflictException(Conflict);
        }

        var after = changes.Aggregate(people.List, (list, c) => PeopleRules.With(list, c.Current.Season.Coaches, c.Updated.Coaches));
        return after.SequenceEqual(people.List) ? null : after;
    }

    private async Task<(IReadOnlyList<Person> List, string? ETag)> PeopleAsync(CancellationToken cancellationToken) =>
        await league.FindAsync<PeopleItem>(PeopleItem.OnlyId, Pk.League, cancellationToken) is { } found ? (found.Item.People, found.ETag) : ([], null);

    private static IReadOnlyList<Coach> WithEmails(IReadOnlyList<Coach> coaches, IReadOnlyList<Person> people)
    {
        var emails = people.ToDictionary(p => p.Id, p => p.Email);
        return [.. coaches.Select(c => c with { Email = emails.GetValueOrDefault(c.PersonId) })];
    }

    /// <summary>A stored season's version: its own etag, and the people's as they were when it was read.</summary>
    private sealed record Version(string Season, string People)
    {
        public static Version Parse(string version) => version.Split('|') is [var season, var people] ? new(season, people) : throw new FormatException("That isn't a season's version.");

        public override string ToString() => $"{Season}|{People}";
    }
}

/// <summary>A person carries their name and sign-in from season to season.</summary>
internal static class PeopleRules
{
    /// <summary>
    /// The people once these coaches are saved. A coach without an email usually means nobody said, so the
    /// person keeps theirs. One who had it <paramref name="before"/> this save has had it taken off them.
    /// </summary>
    /// <exception cref="CommandException">The sign-in is already someone else's.</exception>
    public static IReadOnlyList<Person> With(IReadOnlyList<Person> people, IReadOnlyList<Coach> before, IReadOnlyList<Coach> coaches)
    {
        var linkedBefore = before.Where(c => c.Email is not null).Select(c => c.PersonId).ToHashSet();
        var after = people.ToList();
        foreach (var coach in coaches)
        {
            var email = string.IsNullOrWhiteSpace(coach.Email) ? null : coach.Email.Trim();
            var at = after.FindIndex(p => p.Id == coach.PersonId);
            if (at < 0)
            {
                after.Add(new Person(coach.PersonId, coach.Name, email));
            }
            else
            {
                after[at] = new Person(coach.PersonId, coach.Name, email ?? (linkedBefore.Contains(coach.PersonId) ? null : after[at].Email));
            }
        }

        // One sign-in, one person: otherwise whoever signs in with it would be two coaches.
        var shared = after.Where(p => p.Email is not null).GroupBy(p => p.Email!, StringComparer.OrdinalIgnoreCase).FirstOrDefault(g => g.Count() > 1);
        return shared is null
            ? after
            : throw new CommandException($"That sign-in is already linked to {shared.First().Name}. Reset theirs first.");
    }
}
