using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Fixtures;
using Rff.Domain.Lineups;
using Rff.Domain.Lists;
using Rff.Domain.Players;

namespace Rff.Api;

/// <summary>
/// The league's HTTP endpoints. Each one reads the caller and the body, hands a command to
/// <see cref="LeagueService"/>, and returns the season as it now stands. Rules live in the domain;
/// who may do what lives in <see cref="LeagueAccess"/>.
/// </summary>
public sealed class LeagueFunctions(LeagueService league, ISignIn signIn)
{
    private readonly Endpoint endpoint = new(league, signIn);

    public sealed record RoundLock(bool Locked);

    public sealed record FinalsWeek(string? Name = null);

    [Function("Me")]
    public Task<IActionResult> MeAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "me")] HttpRequest request, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.ProfileAsync(user, cancellationToken)));

    [Function("Seasons")]
    public Task<IActionResult> SeasonsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons")] HttpRequest request, CancellationToken cancellationToken) =>
        endpoint.SeasonsAsync(request, cancellationToken);

    [Function("Season")]
    public Task<IActionResult> SeasonAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.SeasonAsync(request, year, cancellationToken);

    /// <summary>Who has opened the app, for admins.</summary>
    [Function("Visits")]
    public Task<IActionResult> VisitsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/visits")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.VisitsAsync(year, user, cancellationToken)));

    [Function("ChangeList")]
    public Task<IActionResult> ChangeListAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/list-changes")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<ChangeList>(request, year, change => change, cancellationToken);

    [Function("SubmitLineup")]
    public Task<IActionResult> SubmitLineupAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/lineups")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<SubmitLineup>(request, year, lineup => lineup, cancellationToken);

    [Function("SaveScores")]
    public Task<IActionResult> SaveScoresAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/rounds/{round:int}/scores")] HttpRequest request, int year, int round, CancellationToken cancellationToken) =>
        Run<List<ScoreEdit>>(request, year, edits => new SaveScores(round, edits), cancellationToken);

    [Function("SetRoundLock")]
    public Task<IActionResult> SetRoundLockAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/rounds/{round:int}/lock")] HttpRequest request, int year, int round, CancellationToken cancellationToken) =>
        Run<RoundLock>(request, year, body => new SetRoundLock(round, body.Locked), cancellationToken);

    [Function("MakeFixture")]
    public Task<IActionResult> MakeFixtureAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/fixture")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<MakeFixture>(request, year, fixture => fixture, cancellationToken);

    [Function("ScheduleFinals")]
    public Task<IActionResult> ScheduleFinalsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/finals")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<FinalsWeek>(request, year, week => new ScheduleFinals(week.Name), cancellationToken);

    [Function("SetLockouts")]
    public Task<IActionResult> SetLockoutsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/lockouts")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<SetLockouts>(request, year, lockouts => lockouts, cancellationToken);

    /// <summary>Fetches which AFL clubs have a bye in each round. There's no body: the AFL has the answer.</summary>
    [Function("LoadAflByes")]
    public Task<IActionResult> LoadAflByesAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/afl-byes")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.LoadAflByesAsync(year, user, cancellationToken)));

    [Function("SaveSettings")]
    public Task<IActionResult> SaveSettingsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/settings")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<SaveSettings>(request, year, settings => settings, cancellationToken);

    [Function("UpdateCoach")]
    public Task<IActionResult> UpdateCoachAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "patch", Route = "seasons/{year:int}/coaches/{coachId}")] HttpRequest request, int year, string coachId, CancellationToken cancellationToken) =>
        Run<CoachPatch>(request, year, patch => new UpdateCoach(coachId, patch), cancellationToken);

    /// <summary>The coaches nobody signs in as yet, for someone new to pick themselves from.</summary>
    [Function("UnclaimedCoaches")]
    public Task<IActionResult> UnclaimedCoachesAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "unclaimed-coaches")] HttpRequest request, CancellationToken cancellationToken) =>
        Handle(request, async _ => ApiResults.Json(await league.UnclaimedCoachesAsync(cancellationToken)));

    /// <summary>The caller says this is them, and their sign-in is linked to the coach.</summary>
    [Function("ClaimCoach")]
    public Task<IActionResult> ClaimCoachAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/coaches/{coachId}/claim")] HttpRequest request, int year, string coachId, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.ClaimCoachAsync(year, user, coachId, cancellationToken)));

    /// <summary>Admin: takes a coach's sign-in off them, so the coach can be claimed again.</summary>
    [Function("ResetSignIn")]
    public Task<IActionResult> ResetSignInAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = "seasons/{year:int}/coaches/{coachId}/sign-in")] HttpRequest request, int year, string coachId, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.RunAsync(year, user, new ResetSignIn(coachId), cancellationToken)));

    [Function("AddCoach")]
    public Task<IActionResult> AddCoachAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/coaches")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user =>
        {
            var command = await ApiResults.BodyAsync<AddCoach>(request, cancellationToken);
            return ApiResults.Json(await league.AddCoachAsync(year, user, command, cancellationToken));
        });

    /// <summary>Everyone who has coached in the league, for adding a former coach back.</summary>
    [Function("People")]
    public Task<IActionResult> PeopleAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "people")] HttpRequest request, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.PeopleAsync(user, cancellationToken)));

    [Function("RenameCoach")]
    public Task<IActionResult> RenameCoachAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/coaches/{coachId}/name")] HttpRequest request, int year, string coachId, CancellationToken cancellationToken) =>
        Handle(request, async user =>
        {
            var body = await ApiResults.BodyAsync<RenameBody>(request, cancellationToken);
            return ApiResults.Json(await league.RenameCoachAsync(year, user, coachId, body.Name, cancellationToken));
        });

    [Function("RemoveCoach")]
    public Task<IActionResult> RemoveCoachAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = "seasons/{year:int}/coaches/{coachId}")] HttpRequest request, int year, string coachId, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.RunAsync(year, user, new RemoveCoach(coachId), cancellationToken)));

    [Function("SetDraftOrder")]
    public Task<IActionResult> SetDraftOrderAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/draft-order")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<SetDraftOrder>(request, year, order => order, cancellationToken);

    [Function("OpenDraft")]
    public Task<IActionResult> OpenDraftAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/draft/open")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.RunAsync(year, user, new OpenDraft(), cancellationToken)));

    [Function("MakePick")]
    public Task<IActionResult> MakePickAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/draft/picks")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<MakePick>(request, year, pick => pick, cancellationToken);

    [Function("UndoPick")]
    public Task<IActionResult> UndoPickAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = "seasons/{year:int}/draft/picks/last")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.RunAsync(year, user, new UndoPick(), cancellationToken)));

    /// <summary>Where the caller plans to play their players: private to them.</summary>
    /// <summary>Undoes the pick it names. <see cref="UndoPickAsync"/> stays for apps opened before this one.</summary>
    [Function("UndoNamedPick")]
    public Task<IActionResult> UndoNamedPickAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/draft/undo")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<UndoPick>(request, year, pick => pick, cancellationToken);

    [Function("PlannedPositions")]
    public Task<IActionResult> PlannedPositionsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/draft/plan")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.PlannedPositionsAsync(year, user, cancellationToken)));

    [Function("SavePlannedPosition")]
    public Task<IActionResult> SavePlannedPositionAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/draft/plan")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user =>
        {
            var plan = await ApiResults.BodyAsync<PlannedPosition>(request, cancellationToken);
            return ApiResults.Json(await league.SavePlannedPositionAsync(year, user, plan, cancellationToken));
        });

    /// <summary>The caller's wish list and notes for the draft: private to them.</summary>
    [Function("Jottings")]
    public Task<IActionResult> JottingsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/draft/jottings")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.JottingsAsync(year, user, cancellationToken)));

    /// <summary>Changes them. Each change says only what's different about a player.</summary>
    [Function("SaveJottings")]
    public Task<IActionResult> SaveJottingsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "patch", Route = "seasons/{year:int}/draft/jottings")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user =>
        {
            var changes = await ApiResults.BodyAsync<IReadOnlyList<JottingChange>>(request, cancellationToken);
            return ApiResults.Json(await league.SaveJottingsAsync(year, user, changes, cancellationToken));
        });

    /// <summary>Admin: clears every draft pick and puts the season back to setting up.</summary>
    [Function("ResetDraft")]
    public Task<IActionResult> ResetDraftAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/draft/reset")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.RunAsync(year, user, new ResetDraft(), cancellationToken)));

    /// <summary>Checks a pasted AFL list (plain text) and says what importing it would change.</summary>
    [Function("PreviewPlayers")]
    public Task<IActionResult> PreviewPlayersAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/players/preview")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        endpoint.PreviewPlayersAsync(request, year, cancellationToken);

    /// <summary>The AFL's own club lists, with player ids. Nothing changes until they're imported.</summary>
    [Function("AflSquads")]
    public Task<IActionResult> AflSquadsAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "seasons/{year:int}/players/afl")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user => ApiResults.Json(await league.AflSquadsAsync(year, user, cancellationToken)));

    [Function("ImportPlayers")]
    public Task<IActionResult> ImportPlayersAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = "seasons/{year:int}/players")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Run<ImportPlayers>(request, year, import => import, cancellationToken);

    /// <summary>Starts the next season from <paramref name="year"/>.</summary>
    [Function("CreateSeason")]
    public Task<IActionResult> CreateSeasonAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "seasons/{year:int}/next")] HttpRequest request, int year, CancellationToken cancellationToken) =>
        Handle(request, async user =>
        {
            var command = await ApiResults.BodyAsync<CreateSeason>(request, cancellationToken);
            return ApiResults.Json(await league.CreateSeasonAsync(year, user, command, cancellationToken), StatusCodes.Status201Created);
        });

    private Task<IActionResult> Run<TBody>(HttpRequest request, int year, Func<TBody, ISeasonCommand> command, CancellationToken cancellationToken) =>
        endpoint.RunAsync(request, year, command, cancellationToken);

    private Task<IActionResult> Handle(HttpRequest request, Func<LeagueUser, Task<IActionResult>> work) =>
        endpoint.HandleAsync(request, work);
}

/// <summary>The body of a coach rename.</summary>
public sealed record RenameBody(string Name);
