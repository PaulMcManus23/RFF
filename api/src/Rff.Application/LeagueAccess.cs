using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Fixtures;
using Rff.Domain.Lineups;
using Rff.Domain.Lists;
using Rff.Domain.Players;

namespace Rff.Application;

/// <summary>What one signed-in person may do in one season.</summary>
public sealed class LeagueAccess
{
    private readonly bool showsEmails;

    private LeagueAccess(Season season, Coach? coach, bool isAdmin, bool showsEmails)
    {
        Season = season;
        Coach = coach;
        IsAdmin = isAdmin;
        this.showsEmails = showsEmails;
    }

    public Season Season { get; }

    /// <summary>The person's coach in this season, if they coach in it.</summary>
    public Coach? Coach { get; }

    public bool IsAdmin { get; }

    /// <summary>Name for the activity log.</summary>
    public string DisplayName(LeagueUser user) => Coach?.Name ?? user.Name;

    public static LeagueAccess For(Season season, LeagueUser user, LeagueOptions options)
    {
        var (coach, isAdmin) = RoleOf(season.Coaches, user, options);
        // Admins link sign-ins, so they see them. An assistant acts as admin but has no use for them.
        return new LeagueAccess(season, coach, isAdmin, showsEmails: isAdmin && !user.IsAgent);
    }

    /// <summary>Which of a season's coaches the person is, if any, and whether they're an admin of it.</summary>
    public static (Coach? Coach, bool IsAdmin) RoleOf(IReadOnlyList<Coach> coaches, LeagueUser user, LeagueOptions options)
    {
        var coach = user.IsAgent ? null : coaches.FirstOrDefault(c => SameEmail(c.Email, user.Email));
        return (coach, user.IsAgent || coach?.IsAdmin == true || options.AdminEmails.Any(e => SameEmail(e, user.Email)));
    }

    /// <exception cref="ForbiddenException">The person may not run this command.</exception>
    public void Authorize(ISeasonCommand command)
    {
        var allowed = command switch
        {
            // Anyone coaching this season enters scores; the activity log shows who.
            SaveScores => Coach is not null || IsAdmin,

            // Coaches change their own list within the limit; admins any list, and past it.
            ChangeList change => IsAdmin || (Coach?.Id == change.CoachId && !change.Override),

            // Coaches name their own team before the round starts; admins any team, any time.
            SubmitLineup lineup => IsAdmin || (Coach?.Id == lineup.CoachId && !lineup.Override),

            // The coach on the clock picks (the command checks whose turn it is); admins pick for anyone.
            MakePick pick => IsAdmin || Coach?.Id == pick.CoachId,

            // Anyone signed in who isn't a coach here yet can say which one they are. The service checks
            // they aren't one in another season, and that the coach is theirs to claim.
            ClaimCoach => Coach is null,

            OpenDraft or UndoPick or ResetDraft or SaveSettings or UpdateCoach or ResetSignIn or RenameCoach or AddCoach or RemoveCoach or SetDraftOrder or SetRoundLock or ImportPlayers or CreateSeason or MakeFixture or ScheduleFinals or SetLockouts or SetAflByes => IsAdmin,
            _ => false,
        };
        if (!allowed)
        {
            throw new ForbiddenException(IsAdmin || Coach is not null ? "Only an admin can do that." : $"You're not a coach in {Season.Year}.");
        }
    }

    /// <summary>The season as this person may see it: sign-in emails are for admins only.</summary>
    public Season Visible() =>
        showsEmails ? Season : Season with { Coaches = [.. Season.Coaches.Select(c => c with { Email = null })] };

    public static bool SameEmail(string? a, string? b) =>
        a is not null && b is not null && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
}
