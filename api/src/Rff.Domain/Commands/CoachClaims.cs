namespace Rff.Domain.Commands;

/// <summary>A coach nobody signs in as yet, in the season to claim them in.</summary>
public sealed record UnclaimedCoach(int Year, string CoachId, string Name);

/// <summary>
/// Which coaches someone new can claim as themselves. Anyone with a Microsoft account can sign in and
/// claim, so a claim must never make someone an admin: an admin links other admins' sign-ins.
/// </summary>
public static class CoachClaims
{
    /// <summary>
    /// Everyone without a sign-in who coaches in the latest season, or in one that isn't over. A sign-in
    /// is the person's in every season, so being an admin in any season keeps them off the list.
    /// </summary>
    public static IReadOnlyList<UnclaimedCoach> Unclaimed(IReadOnlyCollection<SeasonHead> seasons)
    {
        ArgumentNullException.ThrowIfNull(seasons);
        var latest = seasons.Select(s => s.Year).DefaultIfEmpty().Max();
        var closed = seasons.SelectMany(s => s.Coaches).Where(c => c.Email is not null || c.IsAdmin == true).Select(c => c.PersonId).ToHashSet();
        return [.. seasons
            .Where(s => s.Year == latest || s.Status != SeasonStatus.Complete)
            .SelectMany(s => s.Coaches.Where(c => !closed.Contains(c.PersonId)).Select(c => (c.PersonId, Coach: new UnclaimedCoach(s.Year, c.Id, c.Name))))
            .GroupBy(c => c.PersonId, c => c.Coach)
            .Select(g => g.MaxBy(c => c.Year)!)
            .OrderBy(c => c.Name, StringComparer.OrdinalIgnoreCase)];
    }
}

/// <summary>Someone who has signed in says which coach they are, which links their sign-in to that coach.</summary>
public sealed record ClaimCoach(string CoachId, string Email) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var coach = season.Coaches.FirstOrDefault(c => c.Id == CoachId) ?? throw new CommandException("No such coach this season.");
        if (coach.Email is not null)
        {
            throw new CommandException($"{coach.Name} is already linked to a sign-in. If that's you, ask an admin to reset it.");
        }

        if (coach.IsAdmin == true)
        {
            throw new CommandException($"{coach.Name} is an admin, so an admin has to link their sign-in.");
        }

        return new(
            season with { Coaches = [.. season.Coaches.Select(c => c == coach ? c with { Email = Email } : c)] },
            AuditAction.Coaches,
            $"{coach.Name} signed in and claimed their coach");
    }
}

/// <summary>Takes a coach's sign-in off them, so they (or whoever it should have been) can claim the coach again.</summary>
public sealed record ResetSignIn(string CoachId) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var coach = season.Coaches.FirstOrDefault(c => c.Id == CoachId) ?? throw new CommandException("No such coach this season.");
        if (coach.Email is null)
        {
            throw new CommandException($"{coach.Name} has no sign-in to reset.");
        }

        return new(
            season with { Coaches = [.. season.Coaches.Select(c => c == coach ? c with { Email = null } : c)] },
            AuditAction.Coaches,
            $"{coach.Name}'s sign-in reset");
    }
}
