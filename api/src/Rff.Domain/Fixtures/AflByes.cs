using Rff.Domain.Commands;
using Rff.Domain.Players;

namespace Rff.Domain.Fixtures;

/// <summary>
/// The AFL clubs with a bye in each AFL round. They go by AFL round, not the league's, so changing the AFL
/// round a week is played in brings its byes with it. Nothing is known until an admin fetches them.
/// </summary>
public static class AflByes
{
    /// <summary>The clubs with no game in the AFL round this round is played in.</summary>
    public static IReadOnlyList<string> Of(Season season, Round round) =>
        season.AflByes?.GetValueOrDefault(Fixture.AflRoundOf(round)) ?? [];

    /// <summary>Whether a club's players have no game to play in a round.</summary>
    public static bool HasBye(Season season, Round round, string? club) => club is not null && Of(season, round).Contains(club);
}

/// <summary>
/// Sets which clubs have a bye in every AFL round, replacing what was known. It needs no "was": the clubs come
/// from the AFL, not from what someone saw. Teams already named stay as they are.
/// </summary>
public sealed record SetAflByes(IReadOnlyDictionary<int, IReadOnlyList<string>> Byes) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var byes = new SortedDictionary<int, IReadOnlyList<string>>();
        foreach (var (round, clubs) in Byes.Where(b => b.Value.Count > 0))
        {
            if (round is < SetLockouts.FirstAflRound or > SetLockouts.LastAflRound)
            {
                throw new CommandException(Fixture.Invariant($"An AFL round is between {SetLockouts.FirstAflRound} and {SetLockouts.LastAflRound}."));
            }

            if (clubs.FirstOrDefault(c => !AflImport.Clubs.ContainsKey(c)) is { } unknown)
            {
                throw new CommandException($"There's no AFL club {unknown}.");
            }

            byes[round] = [.. clubs.Distinct().Order(StringComparer.Ordinal)];
        }

        return byes.Count == 0
            ? throw new CommandException("No byes to set.")
            : new(season with { AflByes = byes }, AuditAction.Fixture, $"AFL byes set for AFL round{(byes.Count == 1 ? "" : "s")} {string.Join(", ", byes.Keys)}");
    }
}
