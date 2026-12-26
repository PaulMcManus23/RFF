using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;

namespace Rff.Data;

/// <summary>
/// Keeps seasons in Azure SQL, one table per part of a season. A save writes only the parts a
/// command replaced (commands return new records for what they change and keep the rest), and
/// the season row's rowversion catches anyone who saved first.
/// </summary>
public sealed class SqlSeasonStore(IDbContextFactory<RffDbContext> contexts) : ISeasonStore
{
    private const string Conflict = "Someone else changed this season. Reload and try again.";

    public async Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await db.Seasons.OrderBy(s => s.Year).Select(s => s.Year).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var seasons = await db.Seasons.OrderBy(s => s.Year).Select(s => new { s.Year, s.Status }).ToListAsync(cancellationToken);
        var coaches = (await db.Coaches.AsNoTracking().OrderBy(c => c.Ordinal)
            .Join(db.People, c => c.PersonId, p => p.Id, (c, p) => new { Coach = c, p.Email })
            .ToListAsync(cancellationToken)).ToLookup(c => c.Coach.Year, c => SeasonRows.Coach(c.Coach, c.Email));
        return [.. seasons.Select(s => new SeasonHead(s.Year, SeasonRows.Parse<SeasonStatus>(s.Status), [.. coaches[s.Year]]))];
    }

    public async Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await LoadAsync(db, year, cancellationToken);
    }

    public async Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken)
    {
        var wanted = SeasonRows.NormalEmail(email);
        if (wanted is null)
        {
            return false;
        }

        await using var db = await contexts.CreateDbContextAsync(cancellationToken);

        // The default collation ignores case, as email addresses do.
        return await db.People.AnyAsync(p => p.Email == wanted, cancellationToken);
    }

    public async Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(season);
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await InTransactionAsync(db, async () =>
        {
            if (await db.Seasons.AnyAsync(s => s.Year == season.Year, cancellationToken))
            {
                throw new ConflictException($"There's already a {season.Year} season.");
            }

            var row = new SeasonRow { Year = season.Year, Status = "", Settings = "", LockedRounds = "", UpdatedAt = DateTimeOffset.UtcNow };
            SeasonRows.Fill(row, season);
            db.Seasons.Add(row);
            await UpsertPeopleAsync(db, [], season.Coaches, cancellationToken);
            db.Coaches.AddRange(SeasonRows.Coaches(season));
            db.Players.AddRange(SeasonRows.Players(season));
            db.ListEntries.AddRange(SeasonRows.Lists(season));
            db.HonourRoll.AddRange(SeasonRows.HonourRoll(season));
            db.Records.AddRange(SeasonRows.Records(season));
            AddRounds(db, season, season.Rounds);
            db.Audit.AddRange(SeasonRows.Audit(season, season.Audit.Count));
            await db.SaveChangesAsync(cancellationToken);
            return new StoredSeason(season, Version(row.RowVersion));
        }, cancellationToken);
    }

    public async Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(current);
        ArgumentNullException.ThrowIfNull(updated);
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await InTransactionAsync(db, () => SaveOneAsync(db, current, updated, cancellationToken), cancellationToken);
    }

    public async Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(changes);
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await InTransactionAsync(db, async () =>
        {
            var saved = new List<StoredSeason>();
            foreach (var (current, updated) in changes)
            {
                saved.Add(await SaveOneAsync(db, current, updated, cancellationToken));
            }

            return (IReadOnlyList<StoredSeason>)saved;
        }, cancellationToken);
    }

    private static async Task<StoredSeason> SaveOneAsync(RffDbContext db, StoredSeason current, Season updated, CancellationToken cancellationToken)
    {
        var before = current.Season;
        var year = updated.Year;

        // Claim the season row first: the rowversion check fails if someone saved since we read,
        // and the row stays locked until we commit.
        var row = new SeasonRow { Year = year, Status = "", Settings = "", LockedRounds = "", RowVersion = Convert.FromBase64String(current.Version) };
        db.Seasons.Attach(row);
        SeasonRows.Fill(row, updated);
        row.UpdatedAt = DateTimeOffset.UtcNow;
        db.Entry(row).Property(r => r.Status).IsModified = true;
        db.Entry(row).Property(r => r.Settings).IsModified = true;
        db.Entry(row).Property(r => r.LockedRounds).IsModified = true;
        db.Entry(row).Property(r => r.UpdatedAt).IsModified = true;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(Conflict);
        }

        if (!ReferenceEquals(before.Coaches, updated.Coaches))
        {
            await db.Coaches.Where(c => c.Year == year).ExecuteDeleteAsync(cancellationToken);
            await UpsertPeopleAsync(db, before.Coaches, updated.Coaches, cancellationToken);
            db.Coaches.AddRange(SeasonRows.Coaches(updated));
        }

        if (!ReferenceEquals(before.Players, updated.Players))
        {
            await db.Players.Where(p => p.Year == year).ExecuteDeleteAsync(cancellationToken);
            db.Players.AddRange(SeasonRows.Players(updated));
        }

        if (!ReferenceEquals(before.Lists, updated.Lists))
        {
            await db.ListEntries.Where(l => l.Year == year).ExecuteDeleteAsync(cancellationToken);
            db.ListEntries.AddRange(SeasonRows.Lists(updated));
        }

        if (!ReferenceEquals(before.HonourRoll, updated.HonourRoll))
        {
            await db.HonourRoll.Where(h => h.SeasonYear == year).ExecuteDeleteAsync(cancellationToken);
            db.HonourRoll.AddRange(SeasonRows.HonourRoll(updated));
        }

        if (!ReferenceEquals(before.Records, updated.Records))
        {
            await db.Records.Where(r => r.SeasonYear == year).ExecuteDeleteAsync(cancellationToken);
            db.Records.AddRange(SeasonRows.Records(updated));
        }

        await SaveRoundsAsync(db, before, updated, cancellationToken);
        await SaveAuditAsync(db, before, updated, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return new StoredSeason(updated, Version(row.RowVersion));
    }

    /// <summary>Rewrites only the rounds a command replaced (usually the one being scored).</summary>
    private static async Task SaveRoundsAsync(RffDbContext db, Season before, Season updated, CancellationToken cancellationToken)
    {
        if (ReferenceEquals(before.Rounds, updated.Rounds))
        {
            return;
        }

        var unchanged = updated.Rounds
            .Where(r => before.Rounds.Any(b => ReferenceEquals(b, r)))
            .Select(r => r.Number)
            .ToList();
        var stale = before.Rounds.Select(r => r.Number).Except(unchanged).ToList();
        await db.Rounds.Where(r => r.Year == updated.Year && stale.Contains(r.Number)).ExecuteDeleteAsync(cancellationToken);

        // Ordinals of rounds kept as they were may shift if rounds were inserted before them.
        var ordinals = updated.Rounds.Select((r, i) => (r.Number, i)).ToDictionary(x => x.Number, x => x.i);
        foreach (var number in unchanged)
        {
            var ordinal = ordinals[number];
            await db.Rounds
                .Where(r => r.Year == updated.Year && r.Number == number && r.Ordinal != ordinal)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.Ordinal, ordinal), cancellationToken);
        }

        AddRounds(db, updated, updated.Rounds.Where(r => !unchanged.Contains(r.Number)));
    }

    /// <summary>The audit log only grows (newest first), so a save usually adds one entry.</summary>
    private static async Task SaveAuditAsync(RffDbContext db, Season before, Season updated, CancellationToken cancellationToken)
    {
        if (ReferenceEquals(before.Audit, updated.Audit))
        {
            return;
        }

        var added = updated.Audit.Count - before.Audit.Count;
        var grew = added >= 0 && before.Audit.Select((a, i) => a == updated.Audit[added + i]).All(same => same);
        if (!grew)
        {
            await db.Audit.Where(a => a.Year == updated.Year).ExecuteDeleteAsync(cancellationToken);
        }

        db.Audit.AddRange(SeasonRows.Audit(updated, grew ? added : updated.Audit.Count));
    }

    private static void AddRounds(RffDbContext db, Season season, IEnumerable<Round> rounds)
    {
        var ordinals = season.Rounds.Select((r, i) => (r, i)).ToDictionary(x => x.r.Number, x => x.i);
        foreach (var round in rounds)
        {
            db.Rounds.Add(SeasonRows.Round(season.Year, ordinals[round.Number], round));
            db.Matches.AddRange(SeasonRows.Matches(season.Year, round));
            db.LineupSlots.AddRange(SeasonRows.Slots(season.Year, round));
        }
    }

    /// <summary>
    /// A coach's person carries their name and sign-in email from season to season. A coach without an
    /// email usually means nobody said, so the person keeps theirs. One who had it <paramref name="before"/>
    /// this save has had it taken off them.
    /// </summary>
    private static async Task UpsertPeopleAsync(RffDbContext db, IReadOnlyList<Coach> before, IReadOnlyList<Coach> coaches, CancellationToken cancellationToken)
    {
        var linkedBefore = before.Where(c => c.Email is not null).Select(c => c.PersonId).ToHashSet();
        var ids = coaches.Select(c => c.PersonId).Distinct().ToList();
        var people = await db.People.Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id, cancellationToken);
        foreach (var coach in coaches)
        {
            var email = SeasonRows.NormalEmail(coach.Email);
            if (people.TryGetValue(coach.PersonId, out var person))
            {
                person.Name = coach.Name;
                person.Email = email ?? (linkedBefore.Contains(coach.PersonId) ? null : person.Email);
            }
            else
            {
                people[coach.PersonId] = db.People.Add(new PersonRow { Id = coach.PersonId, Name = coach.Name, Email = email }).Entity;
            }
        }
    }

    private static async Task<StoredSeason?> LoadAsync(RffDbContext db, int year, CancellationToken cancellationToken)
    {
        var row = await db.Seasons.AsNoTracking().SingleOrDefaultAsync(s => s.Year == year, cancellationToken);
        if (row is null)
        {
            return null;
        }

        var coaches = await db.Coaches.AsNoTracking().Where(c => c.Year == year).OrderBy(c => c.Ordinal)
            .Join(db.People, c => c.PersonId, p => p.Id, (c, p) => new { Coach = c, p.Email })
            .ToListAsync(cancellationToken);
        var players = await db.Players.AsNoTracking().Where(p => p.Year == year).OrderBy(p => p.Ordinal).ToListAsync(cancellationToken);
        var lists = await db.ListEntries.AsNoTracking().Where(l => l.Year == year)
            .OrderBy(l => l.ListOrdinal).ThenBy(l => l.Ordinal).ToListAsync(cancellationToken);
        var rounds = await db.Rounds.AsNoTracking().Where(r => r.Year == year).OrderBy(r => r.Ordinal).ToListAsync(cancellationToken);
        var matches = await db.Matches.AsNoTracking().Where(m => m.Year == year).OrderBy(m => m.Ordinal).ToListAsync(cancellationToken);
        var slots = await db.LineupSlots.AsNoTracking().Where(s => s.Year == year).OrderBy(s => s.Ordinal).ToListAsync(cancellationToken);
        var honours = await db.HonourRoll.AsNoTracking().Where(h => h.SeasonYear == year).OrderBy(h => h.Ordinal).ToListAsync(cancellationToken);
        var records = await db.Records.AsNoTracking().Where(r => r.SeasonYear == year).OrderBy(r => r.Ordinal).ToListAsync(cancellationToken);
        var audit = await db.Audit.AsNoTracking().Where(a => a.Year == year).OrderByDescending(a => a.Seq).ToListAsync(cancellationToken);

        var slotsBySide = slots.ToLookup(s => (s.Round, s.Match, s.Side));
        IReadOnlyList<Slot> Lineup(MatchRow m, string side) => [.. slotsBySide[(m.Round, m.Ordinal, side)].Select(SeasonRows.Slot)];
        var matchesByRound = matches.ToLookup(m => m.Round);

        var season = new Season(
            row.Year,
            SeasonRows.Parse<SeasonStatus>(row.Status),
            SeasonRows.FromJson<List<int>>(row.LockedRounds),
            SeasonRows.FromJson<SeasonSettings>(row.Settings),
            [.. coaches.Select(c => SeasonRows.Coach(c.Coach, c.Email))],
            [.. rounds.Select(r => new Round(
                r.Number,
                SeasonRows.Parse<Stage>(r.Stage),
                r.Name,
                [.. matchesByRound[r.Number].Select(m => new Match(m.Home, m.Away, Lineup(m, SeasonRows.Home), Lineup(m, SeasonRows.Away)))])
            {
                AflRound = r.AflRound,
                LocksAt = r.LocksAt,
            })],
            ListsOf(lists, coaches.Select(c => c.Coach.Id)),
            [.. players.Select(p => new PoolPlayer(p.Name, p.Club) { AflId = p.AflId })],
            [.. honours.Select(h => new HonourRollEntry(h.Year, h.Winner, h.RunnerUp))],
            [.. records.Select(r => new RecordScore(r.Round, r.Year, r.Coach, r.Score))],
            [.. audit.Select(SeasonRows.AuditEntry)]);
        return new StoredSeason(season, Version(row.RowVersion));
    }

    /// <summary>
    /// Runs the work in one transaction, retried as a whole when Azure SQL is waking from auto-pause.
    /// </summary>
    private static Task<T> InTransactionAsync<T>(RffDbContext db, Func<Task<T>> work, CancellationToken cancellationToken) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async ct =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var result = await work();
            await transaction.CommitAsync(ct);
            return result;
        }, cancellationToken);

    private static string Version(byte[] rowVersion) => Convert.ToBase64String(rowVersion);

    /// <summary>Each coach's list. A list with no entries has no rows, but every coach still has one (empty while the season is set up).</summary>
    private static Dictionary<string, IReadOnlyList<ListEntry>> ListsOf(IEnumerable<ListEntryRow> rows, IEnumerable<string> coachIds)
    {
        var lists = rows.GroupBy(l => l.CoachId).ToDictionary(g => g.Key, g => (IReadOnlyList<ListEntry>)[.. g.Select(SeasonRows.ListEntry)]);
        foreach (var id in coachIds)
        {
            lists.TryAdd(id, []);
        }

        return lists;
    }
}
