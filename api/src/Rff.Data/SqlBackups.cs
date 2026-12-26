using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;
using Rff.Domain.Draft;

namespace Rff.Data;

/// <summary>Copies the league out of Azure SQL, or into it. Planned positions aren't copied: the wish list replaced them.</summary>
public sealed class SqlBackups(IDbContextFactory<RffDbContext> contexts) : ILeagueBackups
{
    private readonly SqlSeasonStore store = new(contexts);
    private readonly SqlPlayerStats stats = new(contexts);

    public async Task<LeagueBackup> ReadAsync(CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        var seasons = new List<Season>();
        foreach (var year in await store.YearsAsync(cancellationToken))
        {
            seasons.Add((await store.GetAsync(year, cancellationToken))!.Season);
        }

        var jottings = await db.Jottings.AsNoTracking().OrderBy(j => j.Id).ToListAsync(cancellationToken);
        var rounds = new List<StatsBackup>();
        foreach (var year in await db.StatRounds.Select(r => r.Year).Distinct().ToListAsync(cancellationToken))
        {
            foreach (var round in await stats.RoundsAsync(year, cancellationToken))
            {
                rounds.Add(new(year, round, await stats.GamesAsync(year, round.Round, cancellationToken)));
            }
        }

        return new(
            seasons,
            await db.People.Select(p => new PersonBackup(p.Id, p.Name, p.Email)).ToListAsync(cancellationToken),
            [.. jottings.GroupBy(j => (j.Year, j.CoachId)).Select(g => new JottingsBackup(g.Key.Year, g.Key.CoachId, [.. g.Select(SqlJottings.Read)]))],
            await db.Visitors.Select(v => new VisitorBackup(v.Email, v.LastSeen, v.Visits)).ToListAsync(cancellationToken),
            rounds);
    }

    public async Task RestoreAsync(LeagueBackup backup, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(backup);
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        if (await db.Seasons.AnyAsync(cancellationToken) || await db.People.AnyAsync(cancellationToken) || await db.StatRounds.AnyAsync(cancellationToken) || await db.Visitors.AnyAsync(cancellationToken))
        {
            throw new ConflictException("There's already a league in that database.");
        }

        foreach (var season in backup.Seasons)
        {
            await store.AddAsync(season, cancellationToken);
        }

        // Everyone, as they were: a season only names those in it.
        var known = await db.People.ToDictionaryAsync(p => p.Id, cancellationToken);
        foreach (var person in backup.People)
        {
            if (known.GetValueOrDefault(person.Id) is not { } row)
            {
                db.People.Add(row = new PersonRow { Id = person.Id, Name = person.Name });
            }

            (row.Name, row.Email) = (person.Name, person.Email);
        }

        db.Visitors.AddRange(backup.Visitors.Select(v => new VisitorRow { Email = v.Email, LastSeen = v.LastSeen, Visits = v.Visits }));
        foreach (var coach in backup.Jottings)
        {
            foreach (var jotting in coach.Jottings)
            {
                db.Jottings.Add(SqlJottings.Row(coach.Year, coach.CoachId, jotting));
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        foreach (var s in backup.Stats)
        {
            await stats.SaveAsync(s.Year, s.Round, s.Games, cancellationToken);
        }
    }

    public async Task EmptyAsync(CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);

        // The rest of a season, and a round's games, go with them.
        await db.Seasons.ExecuteDeleteAsync(cancellationToken);
        await db.StatRounds.ExecuteDeleteAsync(cancellationToken);
        await db.Visitors.ExecuteDeleteAsync(cancellationToken);
        await db.People.ExecuteDeleteAsync(cancellationToken);
    }
}
