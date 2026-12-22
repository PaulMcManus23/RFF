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

/// <summary>When a coach last opened the app, and how many times they have.</summary>
public sealed record CoachVisits(string CoachId, DateTimeOffset LastSeen, int Visits);

/// <summary>Someone who signed in but isn't linked to a coach: perhaps a coach using another email.</summary>
public sealed record UnlinkedVisits(string Email, DateTimeOffset LastSeen, int Visits);

/// <summary>Who has opened the app: a season's coaches, and sign-ins that aren't linked to anyone.</summary>
public sealed record SeasonVisits(IReadOnlyList<CoachVisits> Coaches, IReadOnlyList<UnlinkedVisits> Unlinked);

public sealed record ImportPreview(ImportDiff Diff, IReadOnlyList<ImportError> Errors, IReadOnlyList<PoolPlayer> Rows);

/// <summary>
/// The API's one entry point to the league: checks who may do what, runs the pure season commands,
/// stamps the activity log and saves.
/// </summary>
public sealed class LeagueService(ISeasonStore store, TimeProvider clock, IOptions<LeagueOptions> options, ILiveUpdates? live = null, IVisitLog? visits = null)
{
    private readonly ILiveUpdates live = live ?? NoLiveUpdates.Instance;

    private readonly IVisitLog visits = visits ?? new InMemoryVisitLog();

    private LeagueOptions Options => options.Value;

    /// <summary>A live-updates connection for a league member.</summary>
    /// <exception cref="NotFoundException">Live updates aren't set up (the app polls instead).</exception>
    public async Task<LiveConnection> ConnectLiveAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        return await live.ConnectAsync(user, cancellationToken) ?? throw new NotFoundException("Live updates aren't set up.");
    }

    /// <summary>Who the person is in each season. The app asks once each time it opens, so this is also a visit.</summary>
    public async Task<Profile> ProfileAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        var member = await IsMemberAsync(user, cancellationToken);
        if (!user.IsAgent)
        {
            await visits.RecordAsync(user.Email, member, clock.GetUtcNow(), cancellationToken);
        }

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

    /// <summary>Who has opened the app, for the season's admins (it shows sign-in emails, so not for assistants).</summary>
    public async Task<SeasonVisits> VisitsAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);
        var season = (await LoadAsync(year, cancellationToken)).Season;
        if (user.IsAgent || !LeagueAccess.For(season, user, Options).IsAdmin)
        {
            throw new ForbiddenException("Only an admin can do that.");
        }

        var all = await visits.ListAsync(cancellationToken);
        return new SeasonVisits(
            [.. season.Coaches.SelectMany(c => all.Where(v => LeagueAccess.SameEmail(v.Email, c.Email)).Select(v => new CoachVisits(c.Id, v.LastSeen, v.Visits)))],
            [.. all.Where(v => !v.Linked && !Options.AdminEmails.Any(e => LeagueAccess.SameEmail(e, v.Email)))
                .OrderByDescending(v => v.LastSeen)
                .Select(v => new UnlinkedVisits(v.Email, v.LastSeen, v.Visits))]);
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

    /// <summary>
    /// Renames a coach in every season they're in, and in every season's honour roll and records,
    /// from the season being looked at. Every season is checked before any is saved: the name must
    /// be free in each, and the caller an admin of each one that changes.
    /// </summary>
    public async Task<Season> RenameCoachAsync(int year, LeagueUser user, string coachId, string name, CancellationToken cancellationToken)
    {
        var viewed = await LoadAsync(year, cancellationToken);
        var coach = viewed.Season.Coaches.FirstOrDefault(c => c.Id == coachId) ?? throw new CommandException("No such coach.");
        var all = new List<StoredSeason>();
        foreach (var y in await store.YearsAsync(cancellationToken))
        {
            all.Add(y == year ? viewed : await LoadAsync(y, cancellationToken));
        }

        var oldNames = all.SelectMany(s => s.Season.Coaches).Where(c => c.PersonId == coach.PersonId).Select(c => c.Name).Distinct().ToList();
        var command = new RenameCoach(coach.PersonId, name, oldNames);
        var at = clock.GetUtcNow();
        var changes = new List<(StoredSeason Stored, Season Next)>();
        foreach (var stored in all)
        {
            var access = LeagueAccess.For(stored.Season, user, Options);
            var next = SeasonCommandRunner.Run(stored.Season, command, access.DisplayName(user), at);
            if (!RenameCoach.Touches(stored.Season, next))
            {
                continue;
            }

            if (!access.IsAdmin)
            {
                throw new ForbiddenException($"Only an admin of {stored.Season.Year} can rename a coach in it.");
            }

            changes.Add((stored, next));
        }

        var result = viewed.Season;
        foreach (var (stored, next) in changes)
        {
            var saved = await store.SaveAsync(stored, next, cancellationToken);
            await live.SeasonChangedAsync(saved.Season.Year, cancellationToken);
            if (saved.Season.Year == year)
            {
                result = saved.Season;
            }
        }

        return LeagueAccess.For(result, user, Options).Visible();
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
