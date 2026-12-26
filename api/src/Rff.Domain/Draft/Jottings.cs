using Rff.Domain.Commands;

namespace Rff.Domain.Draft;

/// <summary>
/// What a coach has jotted on a player for the draft: whether they're on the wish list and where
/// (<paramref name="Rank"/>, lowest first), a note, the positions they could fill, and whether they're a
/// smokie. It's private to the coach, so it's kept apart from the season, which everyone in the league gets.
/// </summary>
public sealed record Jotting(string Player, string? Club, string Note, IReadOnlyList<SlotCode> Positions, bool Smokie, bool Wished, double Rank);

/// <summary>
/// A change to one player's jotting. What's null stays as it is, so a note from one device and a
/// position from another both survive.
/// </summary>
public sealed record JottingChange(
    string Player,
    string? Club = null,
    string? Note = null,
    IReadOnlyList<SlotCode>? Positions = null,
    bool? Smokie = null,
    bool? Wished = null,
    double? Rank = null);

/// <summary>The web app runs the same rules (wish-list.ts).</summary>
public static class JottingRules
{
    public const int NoteLength = 200;
    public const int PlayerLength = 100;
    public const int ClubLength = 8;
    public const int MostChanges = 1000;

    /// <summary>
    /// Checks changes fit. A player needn't be in the season's pool: one who's left the AFL lists can still be on
    /// someone's wish list, and they must be able to take them off.
    /// </summary>
    /// <exception cref="CommandException">A name or note is missing or too long, or there are too many changes.</exception>
    public static void Check(IReadOnlyList<JottingChange> changes)
    {
        ArgumentNullException.ThrowIfNull(changes);
        if (changes.Count > MostChanges)
        {
            throw new CommandException("That's too many changes at once.");
        }

        foreach (var change in changes)
        {
            if (change is null || string.IsNullOrWhiteSpace(change.Player) || change.Player.Length > PlayerLength || change.Club?.Length > ClubLength)
            {
                throw new CommandException("That isn't a player.");
            }

            if (change.Note?.Length > NoteLength)
            {
                throw new CommandException($"A note can be up to {NoteLength} characters.");
            }
        }
    }

    /// <summary>The jotting after a change, or null when there's nothing left to keep.</summary>
    public static Jotting? Apply(Jotting? before, JottingChange change)
    {
        ArgumentNullException.ThrowIfNull(change);
        var after = new Jotting(
            change.Player,
            change.Club,
            change.Note ?? before?.Note ?? "",
            change.Positions is { } positions ? [.. positions.Distinct()] : before?.Positions ?? [],
            change.Smokie ?? before?.Smokie ?? false,
            change.Wished ?? before?.Wished ?? false,
            change.Rank ?? before?.Rank ?? 0);
        return after.Wished || after.Smokie || after.Note.Length > 0 || after.Positions.Count > 0 ? after : null;
    }
}
