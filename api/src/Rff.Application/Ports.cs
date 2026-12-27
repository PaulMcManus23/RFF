namespace Rff.Application;

/// <summary>The signed-in person, as the sign-in provider reports them.</summary>
/// <param name="IsAgent">
/// An assistant (such as Claude) calling with an admin API token: an admin in every season, named
/// in the activity log as itself.
/// </param>
public sealed record LeagueUser(string Email, string Name, bool IsAgent = false);

/// <summary>A season as stored, with the token that detects someone else saving first.</summary>
public sealed record StoredSeason(Season Season, string Version);

/// <summary>Where seasons live. The API uses Cosmos DB; tests and offline dev use memory.</summary>
public interface ISeasonStore
{
    Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken);

    /// <summary>Every season's status and coaches, oldest first, without reading the rest of it.</summary>
    Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken);

    Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken);

    /// <exception cref="ConflictException">The year already exists.</exception>
    Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken);

    /// <summary>Saves <paramref name="updated"/> over <paramref name="current"/>.</summary>
    /// <exception cref="ConflictException">Someone saved the season since <paramref name="current"/> was read.</exception>
    Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken);

    /// <summary>Saves several seasons together: all of them, or (on a conflict) none.</summary>
    /// <exception cref="ConflictException">Someone saved one of the seasons since it was read.</exception>
    Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken);

    /// <summary>Whether a league member (in any season) signs in with this email.</summary>
    Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken);
}

/// <summary>Where a browser connects for live updates, and the token it connects with.</summary>
public sealed record LiveConnection(string Url, string AccessToken);

/// <summary>
/// Live updates: tells every open app that a season changed, so it fetches the season again. The API
/// uses Azure SignalR Service; without it, apps fall back to polling.
/// </summary>
public interface ILiveUpdates
{
    /// <summary>A connection for one signed-in person, or null when live updates aren't set up.</summary>
    Task<LiveConnection?> ConnectAsync(LeagueUser user, CancellationToken cancellationToken);

    /// <summary>Best effort: never throws, since the change is already saved.</summary>
    Task SeasonChangedAsync(int year, CancellationToken cancellationToken);
}

/// <summary>No live updates (offline dev, tests): apps poll instead.</summary>
public sealed class NoLiveUpdates : ILiveUpdates
{
    public static readonly NoLiveUpdates Instance = new();

    public Task<LiveConnection?> ConnectAsync(LeagueUser user, CancellationToken cancellationToken) => Task.FromResult<LiveConnection?>(null);

    public Task SeasonChangedAsync(int year, CancellationToken cancellationToken) => Task.CompletedTask;
}

/// <summary>The AFL's own club lists, with its id for each player.</summary>
public interface IAflSquads
{
    /// <summary>Every club's players for a season.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer, or its lists aren't complete.</exception>
    Task<IReadOnlyList<PoolPlayer>> GetAsync(int year, CancellationToken cancellationToken);
}

/// <summary>The AFL's own fixture.</summary>
public interface IAflFixture
{
    /// <summary>The clubs with a bye in each AFL round of a season, leaving out rounds where everyone plays.</summary>
    /// <exception cref="UpstreamException">The AFL didn't answer, or hasn't said who has byes.</exception>
    Task<IReadOnlyDictionary<int, IReadOnlyList<string>>> ByesAsync(int year, CancellationToken cancellationToken);
}

public sealed class LeagueOptions
{
    /// <summary>
    /// People who are admins in every season, by sign-in email. Set in the app's settings, never in git.
    /// Needed to link the first coaches' sign-ins.
    /// </summary>
    public IReadOnlyCollection<string> AdminEmails { get; set; } = [];

    /// <summary>
    /// SHA-256 hashes (hex) of the API tokens an assistant may use (`rff agent-token` makes one).
    /// Only hashes are configured, so the settings never hold a usable token.
    /// </summary>
    public IReadOnlyCollection<string> AgentTokenHashes { get; set; } = [];

    /// <summary>How the assistant appears in the activity log.</summary>
    public string AgentName { get; set; } = "Claude";
}

public class NotFoundException(string message) : Exception(message);

public class ForbiddenException(string message) : Exception(message);

/// <summary>A service outside RFF let us down.</summary>
public class UpstreamException(string message, Exception? inner = null) : Exception(message, inner);

public class ConflictException(string message) : Exception(message);
