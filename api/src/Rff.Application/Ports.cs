namespace Rff.Application;

/// <summary>The signed-in person, as the sign-in provider reports them.</summary>
/// <param name="IsAgent">
/// An assistant (such as Claude) calling with an admin API token: an admin in every season, named
/// in the activity log as itself.
/// </param>
public sealed record LeagueUser(string Email, string Name, bool IsAgent = false);

/// <summary>A season as stored, with the token that detects someone else saving first.</summary>
public sealed record StoredSeason(Season Season, string Version);

/// <summary>Where seasons live. The API uses SQL; tests and offline dev use memory.</summary>
public interface ISeasonStore
{
    Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken);

    Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken);

    /// <exception cref="ConflictException">The year already exists.</exception>
    Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken);

    /// <summary>Saves <paramref name="updated"/> over <paramref name="current"/>.</summary>
    /// <exception cref="ConflictException">Someone saved the season since <paramref name="current"/> was read.</exception>
    Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken);

    /// <summary>Whether a league member (in any season) signs in with this email.</summary>
    Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken);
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

public class ConflictException(string message) : Exception(message);
