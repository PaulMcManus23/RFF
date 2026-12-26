namespace Rff.Domain;

/// <summary>What a command did to a season, and what to write in the activity log.</summary>
public sealed record CommandResult(Season Season, AuditAction Action, string Detail);

/// <summary>The input breaks a league rule. The message is shown to the coach as is.</summary>
public class CommandException(string message) : Exception(message);

/// <summary>
/// Someone else changed the same thing since the caller saw it. Nothing is saved: they're told what it is
/// now, and saving again goes over it knowingly.
/// </summary>
public sealed class ChangedException(string message) : CommandException(message);

/// <summary>One change to a season. Pure: no I/O, no clock, no current user.</summary>
public interface ISeasonCommand
{
    CommandResult Apply(Season season);
}

/// <summary>A command whose rules depend on when it runs (a team against the round's lockout). Still pure: it's handed the time.</summary>
public interface IClockedSeasonCommand : ISeasonCommand
{
    CommandResult Apply(Season season, DateTimeOffset now);
}

public static class SeasonCommandRunner
{
    /// <summary>Applies a command at <paramref name="at"/> and puts its audit entry first in the season's log.</summary>
    public static Season Run(Season season, ISeasonCommand command, string by, DateTimeOffset at)
    {
        var result = command is IClockedSeasonCommand clocked ? clocked.Apply(season, at) : command.Apply(season);
        return result.Season with { Audit = [new AuditEntry(at, by, result.Action, result.Detail), .. result.Season.Audit] };
    }
}
