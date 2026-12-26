using Rff.Domain.Commands;
using Rff.Domain.Lineups;
using Rff.Domain.Scoring;

namespace Rff.Mcp;

/// <summary>A player's game, as Claude found it (from AFL stats, say).</summary>
/// <param name="Club">Club code or name, to tell apart two players with the same name.</param>
/// <param name="Points">Fantasy points, for a season that takes points. Leave out with <paramref name="Dnp"/> for a player who didn't play.</param>
/// <param name="Goals">For a season that takes stats: give the stats the player's position scores (season_overview lists them).</param>
public sealed record PlayerScore(
    string Player,
    string? Club = null,
    int? Points = null,
    bool? Dnp = null,
    int? Goals = null,
    int? Behinds = null,
    int? Disposals = null,
    int? Tackles = null,
    int? Hitouts = null,
    int? Marks = null)
{
    /// <summary>The stats given, or null when none are.</summary>
    public IReadOnlyDictionary<Stat, int>? Stats()
    {
        (Stat Stat, int? Value)[] given =
        [
            (Stat.Goals, Goals), (Stat.Behinds, Behinds), (Stat.Disposals, Disposals),
            (Stat.Tackles, Tackles), (Stat.Hitouts, Hitouts), (Stat.Marks, Marks),
        ];
        var stats = given.Where(g => g.Value is not null).ToDictionary(g => g.Stat, g => g.Value!.Value);
        return stats.Count == 0 ? null : stats;
    }
}

public sealed record ScoreMatch(IReadOnlyList<ScoreEdit> Edits, IReadOnlyList<string> Matched, IReadOnlyList<string> Unmatched);

/// <summary>
/// Turns scores by player name into edits by match, side and slot. Each named player sits in one
/// coach's team for the round; a name that isn't in any team (or is in two) is reported, not guessed.
/// Teams that weren't named are carried over first, as the API will do when it saves.
/// </summary>
internal static class ScoreMatcher
{
    public static ScoreMatch Match(Season season, int round, IEnumerable<PlayerScore> scores)
    {
        var carried = LineupRules.CarryOver(season, round).Season;
        var games = carried.Rounds.FirstOrDefault(r => r.Number == round)?.Matches
            ?? throw new RffApiException(404, $"There's no round {round} in {season.Year}.");
        var slots = games.SelectMany((m, i) => Seats(m, i)).ToList();

        var edits = new List<ScoreEdit>();
        var matched = new List<string>();
        var unmatched = new List<string>();
        foreach (var score in scores)
        {
            var found = slots.Where(s => Same(s.Slot.Player, score.Player) && (score.Club is null || SameClub(s.Slot.Club, score.Club))).ToList();
            if (found is not [var seat])
            {
                unmatched.Add(found.Count == 0 ? $"{score.Player}: not in any team this round" : $"{score.Player}: in {found.Count} teams; give the club");
                continue;
            }

            var edit = new ScoreEdit(seat.Match, seat.Side, seat.Index)
            {
                Dnp = score.Dnp,
                Player = seat.Slot.Player,
                Club = seat.Slot.Club,
                Was = new ScoreSeen(seat.Slot.Points, seat.Slot.Stats),
            };
            var stats = score.Stats();
            int? points;
            if (stats is not null)
            {
                edit = edit with { Stats = stats };
                points = StatScoring.Points(season.Settings, seat.Slot.Pos, stats);
            }
            else
            {
                if (score.Points is not null || score.Dnp != true)
                {
                    edit = edit with { Points = score.Points };
                }

                points = score.Points;
            }

            edits.Add(edit);
            matched.Add($"{seat.Slot.Player} ({seat.Coach}, {seat.Slot.Pos}): {(score.Dnp == true ? "did not play" : points?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "cleared")}");
        }

        return new ScoreMatch(edits, matched, unmatched);
    }

    private static IEnumerable<(int Match, MatchSide Side, int Index, Slot Slot, string Coach)> Seats(Match match, int index) =>
        match.HomeLineup.Select((s, i) => (index, MatchSide.Home, i, s, match.Home))
            .Concat(match.AwayLineup.Select((s, i) => (index, MatchSide.Away, i, s, match.Away ?? "")))
            .Where(seat => seat.Item4.Player.Length > 0);

    private static bool Same(string a, string b) => string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);

    private static bool SameClub(string? slotClub, string club) =>
        slotClub is not null && (Same(slotClub, club) || Domain.Players.AflImport.ClubCode(club) == slotClub);
}
