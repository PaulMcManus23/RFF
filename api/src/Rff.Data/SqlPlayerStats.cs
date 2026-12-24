using Microsoft.EntityFrameworkCore;
using Rff.Data.Rows;
using Rff.Domain.Players;

namespace Rff.Data;

/// <summary>Keeps player stats in Azure SQL: a row for each round fetched, and one for each player in each match.</summary>
public sealed class SqlPlayerStats(IDbContextFactory<RffDbContext> contexts) : IPlayerStats
{
    public async Task<IReadOnlyList<StoredStats>> RoundsAsync(int year, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await db.StatRounds.Where(r => r.Year == year).OrderBy(r => r.Round)
            .Select(r => new StoredStats(r.Round, r.Matches, r.FetchedAt)).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<PlayerGame>> GamesAsync(int year, int round, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await db.PlayerGames.Where(g => g.Year == year && g.Round == round).OrderBy(g => g.AflId).ThenBy(g => g.MatchId)
            .Select(g => new PlayerGame(g.MatchId, g.AflId, g.Player, g.Club, g.Goals, g.Behinds, g.Disposals, g.Tackles, g.Hitouts, g.Marks))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<RoundGame>> SeasonGamesAsync(int year, int? aflId, CancellationToken cancellationToken)
    {
        await using var db = await contexts.CreateDbContextAsync(cancellationToken);
        return await db.PlayerGames.Where(g => g.Year == year && (aflId == null || g.AflId == aflId))
            .Select(g => new RoundGame(g.Round, new PlayerGame(g.MatchId, g.AflId, g.Player, g.Club, g.Goals, g.Behinds, g.Disposals, g.Tackles, g.Hitouts, g.Marks)))
            .ToListAsync(cancellationToken);
    }

    public async Task SaveAsync(int year, StoredStats stored, IReadOnlyList<PlayerGame> games, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(stored);
        await using var strategyContext = await contexts.CreateDbContextAsync(cancellationToken);
        await strategyContext.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            // A fresh context each try, so a retry doesn't add the rows twice.
            await using var db = await contexts.CreateDbContextAsync(cancellationToken);
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

            // Deleting the round's row takes its games with it.
            await db.StatRounds.Where(r => r.Year == year && r.Round == stored.Round).ExecuteDeleteAsync(cancellationToken);
            db.StatRounds.Add(new StatRoundRow { Year = year, Round = stored.Round, Matches = stored.Matches, FetchedAt = stored.FetchedAt });
            db.PlayerGames.AddRange(games.Select(g => new PlayerGameRow
            {
                Year = year,
                Round = stored.Round,
                MatchId = g.MatchId,
                AflId = g.AflId,
                Player = g.Player,
                Club = g.Club,
                Goals = g.Goals,
                Behinds = g.Behinds,
                Disposals = g.Disposals,
                Tackles = g.Tackles,
                Hitouts = g.Hitouts,
                Marks = g.Marks,
            }));
            try
            {
                await db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException e) when (e.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2627 })
            {
                throw new ConflictException("Someone else is loading this round. Try again.");
            }

            await transaction.CommitAsync(cancellationToken);
        });
    }
}
