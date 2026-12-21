using Microsoft.Extensions.Options;
using Rff.Domain.Commands;
using Rff.Domain.Players;

namespace Rff.Application;

/// <summary>What the signed-in person can see of the league.</summary>
public sealed record Profile(string Email, string Name, bool IsMember, IReadOnlyList<MySeason> Seasons);

/// <summary>One season as the signed-in person sees it: its status, their coach in it and whether they're an admin.</summary>
public sealed record MySeason(int Year, SeasonStatus Status, string? CoachId, bool IsAdmin);

/// <summary>A season in the list the app's season switcher shows.</summary>
public sealed record SeasonSummary(int Year, SeasonStatus Status);

public sealed record ImportPreview(ImportDiff Diff, IReadOnlyList<ImportError> Errors, IReadOnlyList<PoolPlayer> Rows);

/// <summary>
/// The API's one entry point to the league: checks who may do what, runs the pure season commands,
/// stamps the activity log and saves.
/// </summary>
public sealed class LeagueService(ISeasonStore store, TimeProvider clock, IOptions<LeagueOptions> options, ILiveUpdates? live = null)
{
    private readonly ILiveUpdates live = live ?? NoLiveUpdates.Instance;

    private LeagueOptions Options => options.Value;

    /// <summary>A live-updates connection for a league member.</summary>
    /// <exception cref="NotFoundException">Live updates aren't set up (the app polls instead).</exception>
    public async Task<LiveConnection> ConnectLiveAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        return await live.ConnectAsync(user, cancellationToken) ?? throw new NotFoundException("Live updates aren't set up.");
    }

    public async Task<Profile> ProfileAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        var member = await IsMemberAsync(user, cancellationToken);
        var seasons = new List<MySeason>();
        if (member)
        {
            foreach (var year in await store.YearsAsync(cancellationToken))
            {
                var season = (await LoadAsync(year, cancellationToken)).Season;
                var access = LeagueAccess.For(season, user, Options);
                seasons.Add(new MySeason(year, season.Status, access.Coach?.Id, access.IsAdmin));
            }
        }

        return new Profile(user.Email, user.Name, member, seasons);
    }

    public async Task<IReadOnlyList<int>> YearsAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        return await store.YearsAsync(cancellationToken);
    }

    /// <summary>Every season, oldest first, with where it's up to.</summary>
    public async Task<IReadOnlyList<SeasonSummary>> SeasonsAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        var seasons = new List<SeasonSummary>();
        foreach (var year in await store.YearsAsync(cancellationToken))
            seasons.Add(new SeasonSummary(year, (await LoadAsync(year, cancellationToken)).Season.Status));
        return seasons;
    }

    public async Task<Season> GetSeasonAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        var stored = await LoadAsync(year, cancellationToken);
        return LeagueAccess.For(stored.Season, user, Options).Visible();
    }

    /// <summary>Runs one command against a season and saves it.</summary>
    public async Task<Season> RunAsync(int year, LeagueUser user, ISeasonCommand command, CancellationToken cancellationToken)
    {
        var stored = await LoadAsync(year, cancellationToken);
        var access = LeagueAccess.For(stored.Season, user, Options);
        access.Authorize(command);
        var next = SeasonCommandRunner.Run(stored.Season, command, access.DisplayName(user), clock.GetUtcNow());
        var saved = await store.SaveAsync(stored, next, cancellationToken);
        await live.SeasonChangedAsync(year, cancellationToken);
        return LeagueAccess.For(saved.Season, user, Options).Visible();
    }

    /// <summary>Starts a new season from <paramref name="fromYear"/>.</summary>
    public async Task<Season> CreateSeasonAsync(int fromYear, LeagueUser user, CreateSeason command, CancellationToken cancellationToken)
    {
        var previous = await LoadAsync(fromYear, cancellationToken);
        var access = LeagueAccess.For(previous.Season, user, Options);
        access.Authorize(command);
        var next = SeasonCommandRunner.Run(previous.Season, command, access.DisplayName(user), clock.GetUtcNow());

        // The admin starting the season keeps their sign-in and admin rights in it.
        next = next with
        {
            Coaches = [.. next.Coaches.Select(c => previous.Season.Coaches.FirstOrDefault(p => p.PersonId == c.PersonId) is { } before
                ? c with { Email = before.Email, IsAdmin = before.IsAdmin }
                : c)],
        };
        var saved = await store.AddAsync(next, cancellationToken);
        await live.SeasonChangedAsync(saved.Season.Year, cancellationToken);
        return LeagueAccess.For(saved.Season, user, Options).Visible();
    }

    /// <summary>What an AFL list import would change, without changing anything.</summary>
    public async Task<ImportPreview> PreviewImportAsync(int year, LeagueUser user, string text, CancellationToken cancellationToken)
    {
        var stored = await LoadAsync(year, cancellationToken);
        var parsed = AflImport.Parse(text);
        LeagueAccess.For(stored.Season, user, Options).Authorize(new ImportPlayers(parsed.Rows));
        return new ImportPreview(AflImport.Diff(stored.Season, parsed.Rows), parsed.Errors, parsed.Rows);
    }

    private async Task<StoredSeason> LoadAsync(int year, CancellationToken cancellationToken) =>
        await store.GetAsync(year, cancellationToken) ?? throw new NotFoundException($"There's no {year} season.");

    private async Task<bool> IsMemberAsync(LeagueUser user, CancellationToken cancellationToken) =>
        user.IsAgent || Options.AdminEmails.Any(e => LeagueAccess.SameEmail(e, user.Email)) || await store.IsMemberAsync(user.Email, cancellationToken);

    private async Task RequireMemberAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        if (!await IsMemberAsync(user, cancellationToken))
        {
            throw new ForbiddenException("Your sign-in isn't linked to a coach yet. Ask an admin to link it.");
        }
    }
}
