using System.ComponentModel;
using System.Globalization;
using System.Text;
using ModelContextProtocol.Server;
using Rff.Domain.Fixtures;
using Rff.Domain.Scoring;

namespace Rff.Mcp;

/// <summary>
/// The RFF tools Claude sees. Each answers in plain text that reads well in a chat. Every change
/// goes through the API, which checks the league's rules and logs it under the assistant's name.
/// </summary>
[McpServerToolType]
public sealed class RffTools(RffApi api)
{
    [McpServerTool(Name = "list_seasons", ReadOnly = true), Description("Lists the league's seasons by year.")]
    public async Task<string> ListSeasonsAsync(CancellationToken cancellationToken) =>
        $"Seasons: {string.Join(", ", await api.SeasonsAsync(cancellationToken))}";

    [McpServerTool(Name = "season_overview", ReadOnly = true)]
    [Description("A season at a glance: its status and scoring rule, the coaches, and each round with its AFL round, when teams lock, how many scores are in and whether it's locked.")]
    public async Task<string> SeasonOverviewAsync([Description("Season year, e.g. 2026")] int year, CancellationToken cancellationToken)
    {
        var season = await api.SeasonAsync(year, cancellationToken);
        var text = new StringBuilder();
        text.AppendLine(CultureInfo.InvariantCulture, $"{season.Year}: {Spell(season.Status)}, team scoring {Spell(season.Settings.TeamScoring)}.");
        text.AppendLine(CultureInfo.InvariantCulture, $"Coaches: {string.Join(", ", season.Coaches.Select(c => $"{c.Name} ({c.Id})"))}.");
        text.AppendLine(season.Settings.ScoreEntry == ScoreEntry.Stats
            ? "Scores are entered as stats. Points per stat: " + string.Join("; ", season.Settings.StatPoints.OrderBy(p => p.Key).Select(p =>
                $"{p.Key} {string.Join(", ", p.Value.Where(v => v.Value != 0).Select(v => string.Create(CultureInfo.InvariantCulture, $"{Spell(v.Key)} {v.Value}")))}")) + "."
            : "Scores are entered as each player's points.");
        text.AppendLine(CultureInfo.InvariantCulture, $"AFL players in the pool: {season.Players.Count}.");
        foreach (var round in season.Rounds)
        {
            var slots = round.Matches.SelectMany(m => m.HomeLineup.Concat(m.AwayLineup)).Where(s => s.Player.Length > 0).ToList();
            var scored = slots.Count(s => s.Points is not null || s.Dnp == true);
            var locked = season.LockedRounds.Contains(round.Number) ? ", locked" : "";
            var lockout = round.LocksAt is { } at ? $"teams lock {at.UtcDateTime:yyyy-MM-dd HH:mm} UTC" : "no lockout time";
            text.AppendLine(CultureInfo.InvariantCulture, $"- Round {round.Number} ({round.Name}), AFL round {Fixture.AflRoundOf(round)}, {lockout}: {scored}/{slots.Count} players scored{locked}");
        }

        return text.ToString();
    }

    [McpServerTool(Name = "round_teams", ReadOnly = true)]
    [Description("Every team named for a round: each coach's players by position with their club and score so far. Use it to see whose scores are needed.")]
    public async Task<string> RoundTeamsAsync([Description("Season year")] int year, [Description("Round number")] int round, CancellationToken cancellationToken)
    {
        var season = await api.SeasonAsync(year, cancellationToken);
        var games = season.Rounds.FirstOrDefault(r => r.Number == round)
            ?? throw new RffApiException(404, $"There's no round {round} in {year}.");
        var text = new StringBuilder();
        foreach (var match in games.Matches)
        {
            var result = Results.Of(match, season.Settings.TeamScoring);
            if (match.Away is not { } away)
            {
                text.AppendLine(CultureInfo.InvariantCulture, $"{season.CoachName(match.Home)} {result.HomeTotal} (bye)");
                Team(text, season.CoachName(match.Home), match.HomeLineup);
                continue;
            }

            text.AppendLine(CultureInfo.InvariantCulture, $"{season.CoachName(match.Home)} {result.HomeTotal} v {season.CoachName(away)} {result.AwayTotal}");
            Team(text, season.CoachName(match.Home), match.HomeLineup);
            Team(text, season.CoachName(away), match.AwayLineup);
        }

        return text.ToString();
    }

    [McpServerTool(Name = "enter_scores", Destructive = false, Idempotent = true)]
    [Description("""
        Enters a round's scores by player name. A season takes either each player's fantasy points or
        their stats (season_overview says which, and what each stat is worth at each position): for
        stats, give the stats the player's position scores and the points are worked out. Each player
        is found in the team they were named in that round; names that aren't in a team (or are in
        two) are reported back, not guessed.
        A coach who didn't name a team plays last round's team, as the rules say. Set dryRun to see
        the matching without saving.
        """)]
    public async Task<string> EnterScoresAsync(
        [Description("Season year")] int year,
        [Description("Round number")] int round,
        [Description("Scores by player: points, or stats (goals, behinds, disposals, tackles, hitouts, marks). Give club when two players share a name. Set dnp for a player who didn't play.")] IReadOnlyList<PlayerScore> scores,
        [Description("Only show what would be saved")] bool dryRun = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(scores);
        var season = await api.SeasonAsync(year, cancellationToken);
        var match = ScoreMatcher.Match(season, round, scores);
        var text = new StringBuilder();
        if (match.Edits.Count > 0 && !dryRun)
        {
            var saved = await api.SaveScoresAsync(year, round, match.Edits, cancellationToken);
            text.AppendLine(CultureInfo.InvariantCulture, $"Saved: {saved.Audit[0].Detail}.");
        }
        else
        {
            text.AppendLine(match.Edits.Count == 0 ? "Nothing to save." : "Dry run: nothing saved.");
        }

        text.AppendLine(CultureInfo.InvariantCulture, $"Matched {match.Matched.Count}:");
        foreach (var line in match.Matched)
        {
            text.AppendLine(CultureInfo.InvariantCulture, $"- {line}");
        }

        if (match.Unmatched.Count > 0)
        {
            text.AppendLine(CultureInfo.InvariantCulture, $"Not matched {match.Unmatched.Count}:");
            foreach (var line in match.Unmatched)
            {
                text.AppendLine(CultureInfo.InvariantCulture, $"- {line}");
            }
        }

        return text.ToString();
    }

    [McpServerTool(Name = "set_lockouts", Destructive = false, Idempotent = true)]
    [Description("""
        Sets when teams lock for rounds: the first bounce of the AFL round each one is played in.
        season_overview lists each round's AFL round (its own number unless changed, so finals weeks
        are usually AFL rounds 22 to 24). Look up the AFL fixture for those rounds, then pass each
        round's first bounce with its UTC offset, e.g. 2027-03-12T19:40:00+11:00 for 7:40 pm in
        Melbourne during daylight saving. Give aflRound only to change which AFL round a round matches
        (when the Opening Round or byes push them out of line). Rounds left out keep what they have.
        """)]
    public async Task<string> SetLockoutsAsync(
        [Description("Season year")] int year,
        [Description("One entry per round: round, firstBounce (ISO time with offset, or null to clear), and optionally aflRound")] IReadOnlyList<RoundLockout> lockouts,
        CancellationToken cancellationToken = default)
    {
        var season = await api.SeasonAsync(year, cancellationToken);
        var resolved = lockouts.Select(l =>
        {
            var round = season.Rounds.FirstOrDefault(r => r.Number == l.Round)
                ?? throw new RffApiException(404, $"There's no round {l.Round} in {year}.");
            return new Lockout(l.Round, l.AflRound ?? Fixture.AflRoundOf(round), l.FirstBounce);
        }).ToList();
        var saved = await api.SetLockoutsAsync(year, resolved, cancellationToken);
        var text = new StringBuilder();
        text.AppendLine(CultureInfo.InvariantCulture, $"Saved: {saved.Audit[0].Detail}.");
        foreach (var round in saved.Rounds.Where(r => resolved.Any(l => l.Round == r.Number)))
        {
            var at = round.LocksAt is { } t ? $"teams lock {t.UtcDateTime:yyyy-MM-dd HH:mm} UTC" : "no lockout";
            text.AppendLine(CultureInfo.InvariantCulture, $"- {round.Name} (AFL round {Fixture.AflRoundOf(round)}): {at}");
        }

        return text.ToString();
    }

    [McpServerTool(Name = "update_afl_players")]
    [Description("""
        Replaces a season's AFL player pool with a full list (one player per line: "Name, CLUB",
        "Name (Club)", tab-separated, or CSV with a player,club header; clubs as codes or names).
        It always shows what would change. It only saves with apply=true and when every line was understood.
        Players on a coach's list who leave the pool are flagged.
        """)]
    public async Task<string> UpdateAflPlayersAsync(
        [Description("Season year")] int year,
        [Description("The whole AFL list, one player per line")] string list,
        [Description("Save the change (otherwise only preview it)")] bool apply = false,
        CancellationToken cancellationToken = default)
    {
        var preview = await api.PreviewPlayersAsync(year, list, cancellationToken);
        var diff = preview.Diff;
        var text = new StringBuilder();
        text.AppendLine(CultureInfo.InvariantCulture, $"{preview.Rows.Count} players read: {diff.Added.Count} new, {diff.Moved.Count} changed club, {diff.Removed.Count} leaving, {diff.Unchanged} unchanged.");
        Lines(text, "New", diff.Added.Select(p => $"{p.Player} ({p.Club})"));
        Lines(text, "Changed club", diff.Moved.Select(m => $"{m.Player}: {m.From} to {m.To}"));
        Lines(text, "Leaving", diff.Removed.Select(r => $"{r.Player} ({r.Club}){(r.OnList ? ", on a coach's list" : "")}"));
        Lines(text, "Lines not understood", preview.Errors.Select(e => $"line {e.Line}: {e.Text} ({e.Reason})"));

        if (!apply)
        {
            text.AppendLine("Preview only. Run again with apply=true to save.");
        }
        else if (preview.Errors.Count > 0)
        {
            text.AppendLine("Not saved: fix the lines that weren't understood first.");
        }
        else
        {
            var saved = await api.ImportPlayersAsync(year, preview.Rows, cancellationToken);
            text.AppendLine(CultureInfo.InvariantCulture, $"Saved: {saved.Audit[0].Detail}.");
        }

        return text.ToString();
    }

    private static void Team(StringBuilder text, string coach, IReadOnlyList<Slot> lineup)
    {
        text.AppendLine(CultureInfo.InvariantCulture, $"  {coach}:");
        foreach (var slot in lineup.Where(s => s.Player.Length > 0))
        {
            var score = slot.Dnp == true ? "DNP" : slot.Points?.ToString(CultureInfo.InvariantCulture) ?? "-";
            text.AppendLine(CultureInfo.InvariantCulture, $"    {slot.Pos} {slot.Player} ({slot.Club}) {score}");
        }
    }

    private static void Lines(StringBuilder text, string heading, IEnumerable<string> lines)
    {
        var list = lines.ToList();
        if (list.Count == 0)
        {
            return;
        }

        text.AppendLine(CultureInfo.InvariantCulture, $"{heading}:");
        foreach (var line in list.Take(50))
        {
            text.AppendLine(CultureInfo.InvariantCulture, $"- {line}");
        }

        if (list.Count > 50)
        {
            text.AppendLine(CultureInfo.InvariantCulture, $"- ... and {list.Count - 50} more");
        }
    }

    private static string Spell<T>(T value) where T : struct, Enum =>
        System.Text.Json.JsonSerializer.Serialize(value, Domain.Serialization.SeasonJson.Options).Trim('"');
}

/// <summary>A round's lockout as Claude gives it.</summary>
/// <param name="Round">The RFF round number.</param>
/// <param name="FirstBounce">The first bounce of its AFL round, with its UTC offset; null clears the lockout.</param>
/// <param name="AflRound">Only to change which AFL round the round matches; left out, it keeps the one it has.</param>
public sealed record RoundLockout(int Round, DateTimeOffset? FirstBounce, int? AflRound = null);
