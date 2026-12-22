using Rff.Domain.Commands;

namespace Rff.Domain.Draft;

/// <summary>
/// Where a coach plans to play someone they drafted (null: no plan). It's private to the coach, so
/// it's kept apart from the season, which everyone in the league gets.
/// </summary>
public sealed record PlannedPosition(string Player, string? Club = null, SlotCode? Position = null);

/// <summary>The web app runs the same rules (planned-positions.ts).</summary>
public static class PlannedPositionRules
{
    /// <exception cref="CommandException">The player isn't in the season's pool, or its teams have no such position.</exception>
    public static void Check(Season season, PlannedPosition plan)
    {
        if (!season.Players.Any(p => p.Player == plan.Player && p.Club == plan.Club))
        {
            throw new CommandException($"{plan.Player} isn't in this season's AFL lists.");
        }

        if (plan.Position is { } position && !season.Settings.Slots.Contains(position))
        {
            throw new CommandException($"Teams don't have that position in {season.Year}.");
        }
    }
}
