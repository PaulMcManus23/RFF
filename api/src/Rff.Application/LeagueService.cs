using Microsoft.Extensions.Options;
using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Fixtures;
using Rff.Domain.Lineups;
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
public sealed class LeagueService(ISeasonStore store, TimeProvider clock, IOptions<LeagueOptions> options, ILiveUpdates? live = null, IVisitLog? visits = null, IPlannedPositions? plans = null, IAflSquads? squads = null, IJottings? jottings = null, IAflFixture? aflFixture = null)
{
    /// <summary>How often a change is tried when others keep saving first.</summary>
    private const int MostTries = 10;

    private readonly ILiveUpdates live = live ?? NoLiveUpdates.Instance;

    private readonly IVisitLog visits = visits ?? new InMemoryVisitLog();

    private readonly IPlannedPositions plans = plans ?? new InMemoryPlannedPositions();

    private readonly IJottings jottings = jottings ?? new InMemoryJottings();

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
            foreach (var season in await store.HeadsAsync(cancellationToken))
            {
                var (coach, isAdmin) = LeagueAccess.RoleOf(season.Coaches, user, Options);
                seasons.Add(new MySeason(season.Year, season.Status, coach?.Id, isAdmin));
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
        return [.. (await store.HeadsAsync(cancellationToken)).Select(s => new SeasonSummary(s.Year, s.Status))];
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

    /// <summary>Where the caller plans to play their players. Nobody else sees it, admins included.</summary>
    public async Task<IReadOnlyList<PlannedPosition>> PlannedPositionsAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        var coachId = await CoachIdAsync(year, user, cancellationToken);
        return await plans.ListAsync(year, coachId, cancellationToken);
    }

    /// <summary>
    /// Saves where the caller plans to play a player and returns their whole plan. It's private, so it isn't in the
    /// activity log and no other app hears about it.
    /// </summary>
    public async Task<IReadOnlyList<PlannedPosition>> SavePlannedPositionAsync(int year, LeagueUser user, PlannedPosition plan, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(plan);
        var coachId = await CoachIdAsync(year, user, cancellationToken);
        PlannedPositionRules.Check((await LoadAsync(year, cancellationToken)).Season, plan);
        await plans.SaveAsync(year, coachId, plan, cancellationToken);
        return await plans.ListAsync(year, coachId, cancellationToken);
    }

    /// <summary>The caller's wish list and notes for the draft. Nobody else sees them, admins included.</summary>
    public async Task<IReadOnlyList<Jotting>> JottingsAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        var coachId = await CoachIdAsync(year, user, cancellationToken);
        return await jottings.ListAsync(year, coachId, cancellationToken);
    }

    /// <summary>
    /// Changes the caller's wish list and notes, and returns them all. They're private, so they aren't in the
    /// activity log and no other app hears about it.
    /// </summary>
    public async Task<IReadOnlyList<Jotting>> SaveJottingsAsync(int year, LeagueUser user, IReadOnlyList<JottingChange> changes, CancellationToken cancellationToken)
    {
        var coachId = await CoachIdAsync(year, user, cancellationToken);
        JottingRules.Check(changes);
        await jottings.SaveAsync(year, coachId, changes, cancellationToken);
        return await jottings.ListAsync(year, coachId, cancellationToken);
    }

    /// <summary>The caller's coach in a season. Notes are saved every few seconds, so this doesn't read the whole season.</summary>
    private async Task<string> CoachIdAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        var season = (await store.HeadsAsync(cancellationToken)).FirstOrDefault(s => s.Year == year) ?? throw NoSeason(year);
        var (coach, _) = LeagueAccess.RoleOf(season.Coaches, user, Options);
        return (coach ?? throw new ForbiddenException($"You're not a coach in {year}.")).Id;
    }

    /// <summary>Runs one command against a season and saves it.</summary>
    public Task<Season> RunAsync(int year, LeagueUser user, ISeasonCommand command, CancellationToken cancellationToken) =>
        CanRunAgain(command)
            ? OnLatestAsync(() => RunOnceAsync(year, user, command, cancellationToken), cancellationToken)
            : RunOnceAsync(year, user, command, cancellationToken);

    /// <summary>
    /// Whether a change still means the same once someone else has saved. It does when it says what it was
    /// changed from (the rules then refuse it if that has gone), or changes only what it names. One that
    /// replaces something without having seen it is refused instead, for the person to look first.
    /// </summary>
    private static bool CanRunAgain(ISeasonCommand command) => command switch
    {
        UndoPick { Overall: null } or MakePick { Overall: null } => false,
        SaveSettings { Was: null } or SetDraftOrder { Was: null } or SubmitLineup { Was: null } => false,
        SaveScores scores => scores.Edits.All(e => e.Was is not null),
        ResetDraft or MakeFixture or ImportPlayers => false,
        _ => true,
    };

    private async Task<Season> RunOnceAsync(int year, LeagueUser user, ISeasonCommand command, CancellationToken cancellationToken)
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
    /// The coaches nobody signs in as yet. Anyone signed in sees their names, in the league or not:
    /// that's how someone new says who they are.
    /// </summary>
    public async Task<IReadOnlyList<UnclaimedCoach>> UnclaimedCoachesAsync(CancellationToken cancellationToken) =>
        CoachClaims.Unclaimed(await store.HeadsAsync(cancellationToken));

    /// <summary>Links the caller's sign-in to a coach nobody signs in as yet, which lets them into the league.</summary>
    /// <exception cref="ForbiddenException">Their sign-in already has a coach.</exception>
    /// <exception cref="CommandException">The coach isn't there to claim: someone has them, or an admin must link them.</exception>
    public Task<Season> ClaimCoachAsync(int year, LeagueUser user, string coachId, CancellationToken cancellationToken) =>
        OnLatestAsync(() => ClaimCoachOnceAsync(year, user, coachId, cancellationToken), cancellationToken);

    private async Task<Season> ClaimCoachOnceAsync(int year, LeagueUser user, string coachId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);
        if (user.IsAgent || await store.IsMemberAsync(user.Email, cancellationToken))
        {
            throw new ForbiddenException("Your sign-in is already linked to a coach. Refresh to open the league.");
        }

        // They're not in the league yet, so a refusal says nothing about a coach they weren't offered.
        var coach = CoachClaims.Unclaimed(await store.HeadsAsync(cancellationToken)).FirstOrDefault(c => c.Year == year && c.CoachId == coachId)
            ?? throw new CommandException("That coach can't be claimed any more. Pick another, or ask an admin to link your sign-in.");
        var stored = await LoadAsync(year, cancellationToken);
        var command = new ClaimCoach(coachId, user.Email.Trim());
        LeagueAccess.For(stored.Season, user, Options).Authorize(command);

        // Logged under the coach's name: a sign-in without a name goes by its email, which only admins may see.
        var next = SeasonCommandRunner.Run(stored.Season, command, coach.Name, clock.GetUtcNow());
        var saved = await store.SaveAsync(stored, next, cancellationToken);
        await live.SeasonChangedAsync(year, cancellationToken);
        return LeagueAccess.For(saved.Season, user, Options).Visible();
    }

    /// <summary>
    /// Renames a coach in every season they're in, and in every season's honour roll and records,
    /// from the season being looked at. Every season is checked before any is saved: the name must
    /// be free in each, and the caller an admin of each one that changes.
    /// </summary>
    public Task<Season> RenameCoachAsync(int year, LeagueUser user, string coachId, string name, CancellationToken cancellationToken) =>
        OnLatestAsync(() => RenameCoachOnceAsync(year, user, coachId, name, cancellationToken), cancellationToken);

    private async Task<Season> RenameCoachOnceAsync(int year, LeagueUser user, string coachId, string name, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        var all = await LoadAllAsync(cancellationToken);
        var viewed = all.FirstOrDefault(s => s.Season.Year == year) ?? throw new NotFoundException($"There's no {year} season.");
        var coach = viewed.Season.Coaches.FirstOrDefault(c => c.Id == coachId) ?? throw new CommandException("No such coach.");

        // A name is one person's across the league: the honour roll and records keep names as text.
        var other = LeaguePeople.Of(all.Select(s => s.Season.Head))
            .FirstOrDefault(p => p.PersonId != coach.PersonId && string.Equals(p.Name, name?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (other is not null)
        {
            throw new CommandException($"{other.Name} is already a coach in the league ({other.LastSeason}).");
        }

        var oldNames = all.SelectMany(s => s.Season.Coaches).Where(c => c.PersonId == coach.PersonId).Select(c => c.Name).Distinct().ToList();
        var command = new RenameCoach(coach.PersonId, name ?? "", oldNames);
        var at = clock.GetUtcNow();
        var changes = new List<(StoredSeason Current, Season Updated)>();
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

        // Every season or none: a conflict part way must not leave the name changed in only some.
        var saved = await store.SaveAllAsync(changes, cancellationToken);
        foreach (var season in saved)
        {
            await live.SeasonChangedAsync(season.Season.Year, cancellationToken);
        }

        var result = saved.FirstOrDefault(s => s.Season.Year == year)?.Season ?? viewed.Season;
        return LeagueAccess.For(result, user, Options).Visible();
    }

    /// <summary>Everyone who has coached in the league, for choosing a former coach who rejoins.</summary>
    public async Task<IReadOnlyList<LeaguePerson>> PeopleAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        await RequireMemberAsync(user, cancellationToken);
        return LeaguePeople.Of(await store.HeadsAsync(cancellationToken));
    }

    /// <summary>Adds a coach to a season being set up: someone new, or a former coach rejoining.</summary>
    public Task<Season> AddCoachAsync(int year, LeagueUser user, AddCoach command, CancellationToken cancellationToken) =>
        OnLatestAsync(() => AddCoachOnceAsync(year, user, command, cancellationToken), cancellationToken);

    private async Task<Season> AddCoachOnceAsync(int year, LeagueUser user, AddCoach command, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(command);
        var all = await LoadAllAsync(cancellationToken);
        var stored = all.FirstOrDefault(s => s.Season.Year == year) ?? throw new NotFoundException($"There's no {year} season.");
        var access = LeagueAccess.For(stored.Season, user, Options);
        access.Authorize(command);
        var people = LeaguePeople.Of(all.Select(s => s.Season.Head));
        var next = WithSignIns(SeasonCommandRunner.Run(stored.Season, command with { People = people }, access.DisplayName(user), clock.GetUtcNow()), all);
        var saved = await store.SaveAsync(stored, next, cancellationToken);
        await live.SeasonChangedAsync(year, cancellationToken);
        return LeagueAccess.For(saved.Season, user, Options).Visible();
    }

    /// <summary>A coach who rejoins keeps the sign-in they last had.</summary>
    private static Season WithSignIns(Season season, IEnumerable<StoredSeason> all)
    {
        var emails = all.Select(s => s.Season).OrderBy(s => s.Year)
            .SelectMany(s => s.Coaches).Where(c => c.Email is not null)
            .GroupBy(c => c.PersonId).ToDictionary(g => g.Key, g => g.Last().Email);
        return season.Coaches.Any(c => c.Email is null && emails.ContainsKey(c.PersonId))
            ? season with { Coaches = [.. season.Coaches.Select(c => c.Email is null && emails.TryGetValue(c.PersonId, out var email) ? c with { Email = email } : c)] }
            : season;
    }

    /// <summary>Starts a new season from <paramref name="fromYear"/>.</summary>
    public async Task<Season> CreateSeasonAsync(int fromYear, LeagueUser user, CreateSeason command, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(command);
        var previous = await LoadAsync(fromYear, cancellationToken);
        var access = LeagueAccess.For(previous.Season, user, Options);
        access.Authorize(command);
        var all = await LoadAllAsync(cancellationToken);
        if (all.Any(s => s.Season.Year == command.Year))
        {
            throw new ConflictException($"There's already a {command.Year} season.");
        }

        var next = SeasonCommandRunner.Run(previous.Season, command with { People = LeaguePeople.Of(all.Select(s => s.Season.Head)) }, access.DisplayName(user), clock.GetUtcNow());

        // Everyone keeps their sign-in, and last season's admins stay admins.
        next = WithSignIns(next with
        {
            Coaches = [.. next.Coaches.Select(c => previous.Season.Coaches.FirstOrDefault(p => p.PersonId == c.PersonId) is { } before
                ? c with { Email = before.Email, IsAdmin = before.IsAdmin }
                : c)],
        }, all);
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

    /// <summary>The AFL's own club lists for the season, for an admin to preview and import.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer, or its lists aren't complete.</exception>
    public async Task<IReadOnlyList<PoolPlayer>> AflSquadsAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        var stored = await LoadAsync(year, cancellationToken);
        LeagueAccess.For(stored.Season, user, Options).Authorize(new ImportPlayers([]));
        return squads is null ? throw new NotFoundException("Fetching from the AFL isn't set up.") : await squads.GetAsync(year, cancellationToken);
    }

    /// <summary>Fetches which AFL clubs have a bye in each round, and saves them to the season.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer, or hasn't said who has byes. What's saved stays.</exception>
    public async Task<Season> LoadAflByesAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        var stored = await LoadAsync(year, cancellationToken);
        LeagueAccess.For(stored.Season, user, Options).Authorize(new SetAflByes(new Dictionary<int, IReadOnlyList<string>>()));
        var byes = aflFixture is null ? throw new NotFoundException("Fetching from the AFL isn't set up.") : await aflFixture.ByesAsync(year, cancellationToken);
        return await RunAsync(year, user, new SetAflByes(byes), cancellationToken);
    }

    /// <summary>Checks the person may enter scores in the season, as anyone loading player stats must.</summary>
    /// <exception cref="ForbiddenException">They aren't a coach or an admin in it.</exception>
    public async Task RequireScorerAsync(int year, LeagueUser user, CancellationToken cancellationToken)
    {
        var stored = await LoadAsync(year, cancellationToken);
        LeagueAccess.For(stored.Season, user, Options).Authorize(new SaveScores(0, []));
    }

    private async Task<List<StoredSeason>> LoadAllAsync(CancellationToken cancellationToken)
    {
        var all = new List<StoredSeason>();
        foreach (var year in await store.YearsAsync(cancellationToken))
        {
            all.Add(await LoadAsync(year, cancellationToken));
        }

        return all;
    }

    private async Task<StoredSeason> LoadAsync(int year, CancellationToken cancellationToken) =>
        await store.GetAsync(year, cancellationToken) ?? throw NoSeason(year);

    private static NotFoundException NoSeason(int year) => new($"There's no {year} season.");

    /// <summary>
    /// Runs a change again, on the season as it now is, when someone else saved first: both changes stay.
    /// The rules and permissions are checked afresh each time.
    /// </summary>
    private static async Task<T> OnLatestAsync<T>(Func<Task<T>> change, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await change();
            }
            catch (ConflictException) when (attempt < MostTries)
            {
                await Task.Delay(TimeSpan.FromMilliseconds(Random.Shared.Next(10, 40) * attempt), cancellationToken);
            }
        }
    }

    private async Task<bool> IsMemberAsync(LeagueUser user, CancellationToken cancellationToken) =>
        user.IsAgent || Options.AdminEmails.Any(e => LeagueAccess.SameEmail(e, user.Email)) || await store.IsMemberAsync(user.Email, cancellationToken);

    /// <summary>Checks the person is in the league, as anyone reading its data must be.</summary>
    /// <exception cref="ForbiddenException">Their sign-in isn't linked to a coach, and they aren't an admin.</exception>
    public async Task RequireMemberAsync(LeagueUser user, CancellationToken cancellationToken)
    {
        if (!await IsMemberAsync(user, cancellationToken))
        {
            throw new ForbiddenException("Your sign-in isn't linked to a coach yet. Ask an admin to link it.");
        }
    }
}
