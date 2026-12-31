using System.Globalization;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Rff.Domain.Fixtures;
using Rff.Domain.Lineups;
using Rff.Domain.Scoring;

namespace Rff.Domain.Commands;

/// <summary>A season's settings as someone saw them before changing any.</summary>
public sealed record SettingsSeen(SeasonSettings Settings, SeasonStatus Status);

/// <param name="Was">
/// What the form started from. Only what differs from it is saved, so two admins changing different
/// settings both keep their changes. Without it, every setting is saved.
/// </param>
public sealed record SaveSettings(SeasonSettings Settings, SeasonStatus Status, SettingsSeen? Was = null) : ISeasonCommand
{
    public CommandResult Apply(Season season) =>
        (Was is null ? this : SettingsMerge.Onto(season, this, Was)).ApplyAll(season);

    private CommandResult ApplyAll(Season season)
    {
        var split = (int)Math.Round(Settings.PrizeSplit.Sum() * 100);
        if (split != 100)
        {
            throw new CommandException($"Prize split adds up to {split}%, needs 100%.");
        }

        if (Settings.StatPoints.Values.SelectMany(p => p.Values).Any(v => v < 0))
        {
            throw new CommandException("A stat can't be worth less than nothing.");
        }

        // Every round of a season is scored the same way: player scoring is fixed once it's under way.
        if (StatScoring.IsFixed(season.Status) && !StatScoring.SameScoring(season.Settings, Settings))
        {
            throw new CommandException($"Player scoring is fixed for {season.Year}: it can only change before the season starts.");
        }

        if (Status.IsUnderWay() && !season.Status.IsUnderWay() && !season.Rounds.Any(r => r.Stage == Stage.Regular))
        {
            throw new CommandException($"{season.Year} can't start without a fixture: make it under Fixture first.");
        }

        return new(season with { Settings = Settings, Status = Status }, AuditAction.Settings, $"Season {season.Year} settings saved");
    }
}

/// <summary>Fields left null stay as they are.</summary>
public sealed record CoachPatch(bool? Paid = null, bool? IsAdmin = null, string? Email = null, decimal? Owed = null);

public sealed record UpdateCoach(string CoachId, CoachPatch Patch) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var coach = season.Coaches.FirstOrDefault(c => c.Id == CoachId) ?? throw new CommandException("No such coach this season.");
        if (Patch.Email is { } email && season.Coaches.FirstOrDefault(c => c != coach && string.Equals(c.Email?.Trim(), email.Trim(), StringComparison.OrdinalIgnoreCase)) is { } other)
        {
            throw new CommandException($"That sign-in is linked to {other.Name}. Reset theirs first.");
        }

        var updated = coach with
        {
            Paid = Patch.Paid ?? coach.Paid,
            IsAdmin = Patch.IsAdmin ?? coach.IsAdmin,
            Email = Patch.Email ?? coach.Email,
            Owed = Patch.Owed ?? coach.Owed,
        };
        var detail = Patch switch
        {
            { Paid: { } paid } => $"{coach.Name} marked {(paid ? "paid" : "unpaid")}",
            { IsAdmin: { } admin } => $"{coach.Name} {(admin ? "made" : "no longer")} an admin",
            { Email: not null } => $"{coach.Name}'s sign-in linked",
            _ => $"{coach.Name} updated",
        };
        return new(season with { Coaches = [.. season.Coaches.Select(c => c == coach ? updated : c)] }, AuditAction.Coaches, detail);
    }
}

public static partial class Setup
{
    public static void Require(Season season)
    {
        if (season.Status != SeasonStatus.Setup)
        {
            throw new CommandException("Coaches and draft order are fixed once the draft opens.");
        }
    }

    public static string CoachIdFor(string name) => NonWord().Replace(name.Trim().ToLowerInvariant(), "-");

    [GeneratedRegex(@"\W+")]
    private static partial Regex NonWord();
}

/// <summary>
/// Adds a coach to a season being set up: a former coach by <paramref name="PersonId"/> (they rejoin
/// as the same person, history and sign-in included), or someone new by <paramref name="Name"/>.
/// </summary>
public sealed record AddCoach(string? Name = null, string? PersonId = null) : ISeasonCommand
{
    /// <summary>Everyone who has coached in the league. The service fills this in; a request can't.</summary>
    [JsonIgnore]
    public IReadOnlyList<LeaguePerson> People { get; init; } = [];

    public CommandResult Apply(Season season)
    {
        Setup.Require(season);
        var coach = PersonId is null ? NewCoach(season) : FormerCoach(season, PersonId);
        return new(
            season with
            {
                Coaches = [.. season.Coaches, coach],
                // They go last, which nobody chose: the order needs setting again.
                DraftOrderSet = null,
                Lists = new Dictionary<string, IReadOnlyList<ListEntry>>(season.Lists) { [coach.Id] = [] },
            },
            AuditAction.Coaches,
            $"{coach.Name} {(PersonId is null ? "added to" : "rejoins")} {season.Year}");
    }

    private Coach NewCoach(Season season)
    {
        var name = Name?.Trim() ?? "";
        if (name.Length == 0)
        {
            throw new CommandException("A coach needs a name.");
        }

        if (season.Coaches.Any(c => string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new CommandException($"{name} is already in {season.Year}.");
        }

        LeaguePeople.RequireNewName(name, People);
        var id = LeaguePeople.UniqueId(name, LeaguePeople.TakenIds(season, People));
        return new Coach(id, id, name, season.Coaches.Count + 1, 0, false);
    }

    private Coach FormerCoach(Season season, string personId)
    {
        var person = People.FirstOrDefault(p => p.PersonId == personId) ?? throw new CommandException("No such former coach.");
        if (season.Coaches.Any(c => c.PersonId == personId))
        {
            throw new CommandException($"{person.Name} is already in {season.Year}.");
        }

        if (season.Coaches.Any(c => string.Equals(c.Name, person.Name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new CommandException($"Someone in {season.Year} is already called {person.Name}.");
        }

        // They come back under the id they last had, unless someone in this season has it.
        var id = season.Coaches.Any(c => c.Id == person.CoachId)
            ? LeaguePeople.UniqueId(person.Name, LeaguePeople.TakenIds(season, People))
            : person.CoachId;
        return new Coach(id, personId, person.Name, season.Coaches.Count + 1, 0, false);
    }
}

/// <summary>
/// Takes a coach out of a season that's being set up: their (empty) list goes, and the draft order
/// closes the gap. A fixture already made included them, so it's cleared to be made again. The
/// season's only admin stays, so nobody is locked out of setting it up.
/// </summary>
public sealed record RemoveCoach(string CoachId) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        Setup.Require(season);
        var coach = season.Coaches.FirstOrDefault(c => c.Id == CoachId) ?? throw new CommandException("No such coach.");
        if (coach.IsAdmin == true && !season.Coaches.Any(c => c.IsAdmin == true && c.Id != CoachId))
        {
            throw new CommandException($"{coach.Name} is the only admin of {season.Year}. Make someone else an admin first.");
        }

        var order = season.Coaches.Where(c => c.Id != CoachId).OrderBy(c => c.DraftPosition).Select(c => c.Id).ToList();
        var hadFixture = season.Rounds.Count > 0;
        return new(
            season with
            {
                Coaches = [.. season.Coaches.Where(c => c.Id != CoachId).Select(c => c with { DraftPosition = order.IndexOf(c.Id) + 1 })],
                Lists = season.Lists.Where(l => l.Key != CoachId).ToDictionary(l => l.Key, l => l.Value),
                Rounds = hadFixture ? [] : season.Rounds,
            },
            AuditAction.Coaches,
            $"{coach.Name} removed from {season.Year}{(hadFixture ? ". The fixture was cleared: make it again" : "")}");
    }
}

/// <summary>
/// A person's new name, in one season: their coach, and the honour roll and records, which keep
/// names as text. <paramref name="OldNames"/> is every name the person has had in any season. A
/// rename runs on every season (<c>LeagueService.RenameCoachAsync</c>); parts with nothing to
/// change stay the same objects, so <see cref="Touches"/> says whether a season changed at all.
/// </summary>
public sealed record RenameCoach(string PersonId, string Name, IReadOnlyList<string> OldNames) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        var name = Name.Trim();
        if (name.Length == 0)
        {
            throw new CommandException("A coach needs a name.");
        }

        if (season.Coaches.Any(c => c.PersonId != PersonId && string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new CommandException($"{name} is already a coach in {season.Year}.");
        }

        bool Old(string? n) => n is not null && n != name && OldNames.Contains(n);
        var coaches = season.Coaches.Any(c => c.PersonId == PersonId && c.Name != name)
            ? [.. season.Coaches.Select(c => c.PersonId == PersonId ? c with { Name = name } : c)]
            : season.Coaches;
        var honourRoll = season.HonourRoll.Any(h => Old(h.Winner) || Old(h.RunnerUp))
            ? [.. season.HonourRoll.Select(h => h with { Winner = Old(h.Winner) ? name : h.Winner, RunnerUp = Old(h.RunnerUp) ? name : h.RunnerUp })]
            : season.HonourRoll;
        var records = season.Records.Any(r => Old(r.Coach))
            ? [.. season.Records.Select(r => Old(r.Coach) ? r with { Coach = name } : r)]
            : season.Records;
        var was = season.Coaches.FirstOrDefault(c => c.PersonId == PersonId)?.Name ?? OldNames.FirstOrDefault(n => n != name) ?? name;
        return new(season with { Coaches = coaches, HonourRoll = honourRoll, Records = records }, AuditAction.Coaches, $"{was} renamed {name}");
    }

    /// <summary>Whether the rename changed anything in this season.</summary>
    public static bool Touches(Season before, Season after) =>
        !ReferenceEquals(before.Coaches, after.Coaches) || !ReferenceEquals(before.HonourRoll, after.HonourRoll) || !ReferenceEquals(before.Records, after.Records);
}

/// <summary><paramref name="Order"/> is every coach id, first pick first.</summary>
/// <param name="Was">The order the caller saw. If it has changed since, nothing is saved.</param>
public sealed record SetDraftOrder(IReadOnlyList<string> Order, IReadOnlyList<string>? Was = null) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        Setup.Require(season);
        if (!Order.Order(StringComparer.Ordinal).SequenceEqual(season.Coaches.Select(c => c.Id).Order(StringComparer.Ordinal)))
        {
            throw new CommandException("The draft order must list every coach once.");
        }

        var now = season.Coaches.OrderBy(c => c.DraftPosition).Select(c => c.Id).ToList();
        if (Was is not null && !now.SequenceEqual(Was) && !now.SequenceEqual(Order))
        {
            throw new ChangedException("Someone else changed the draft order. Check it, then try again.");
        }

        var order = Order.ToList();
        return new(
            season with
            {
                Coaches = [.. season.Coaches.Select(c => c with { DraftPosition = order.IndexOf(c.Id) + 1 })],
                DraftOrderSet = true,
            },
            AuditAction.Coaches,
            $"Draft order: {string.Join(", ", Order.Select(season.CoachName))}");
    }
}

public enum MatchSide { Home, Away }

/// <summary>
/// One score change. <see cref="Points"/> and <see cref="Dnp"/> change only when given; sending
/// points as null clears a score.
/// </summary>
public sealed record ScoreEdit(int Match, MatchSide Side, int Slot)
{
    private readonly int? points;

    public int? Points
    {
        get => points;
        init
        {
            points = value;
            HasPoints = true;
        }
    }

    [JsonIgnore]
    public bool HasPoints { get; private init; }

    /// <summary>The player's stats, for a season that enters stats. Empty clears the score.</summary>
    public IReadOnlyDictionary<Stat, int>? Stats { get; init; }

    public bool? Dnp { get; init; }

    /// <summary>Whose score it is. The edit follows them if their team changed since, and never lands on anyone else.</summary>
    public string? Player { get; init; }

    public string? Club { get; init; }

    /// <summary>The score as the caller saw it. If someone else has changed it since, nothing is saved.</summary>
    public ScoreSeen? Was { get; init; }
}

/// <summary>A player's score as someone saw it before changing it. All null: it was blank.</summary>
public sealed record ScoreSeen(int? Points = null, IReadOnlyDictionary<Stat, int>? Stats = null);

public sealed record SaveScores(int Round, IReadOnlyList<ScoreEdit> Edits) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        if (season.LockedRounds.Contains(Round))
        {
            throw new CommandException($"Round {Round} is locked.");
        }

        if (season.Rounds.All(r => r.Number != Round))
        {
            throw new CommandException("No such round.");
        }

        // Rule 2.6: a coach who didn't name a team plays last round's, so scores go against that team.
        var (withTeams, carried) = LineupRules.CarryOver(season, Round);
        var round = withTeams.Rounds.First(r => r.Number == Round);
        var edits = ScoreMerge.Onto(round, Edits);
        var entry = ScoreEntries.For(season.Settings.ScoreEntry);
        var updated = round with
        {
            Matches = [.. round.Matches.Select((m, mi) => m with
            {
                HomeLineup = ApplyTo(edits, m.HomeLineup, mi, MatchSide.Home, entry, season.Settings),
                AwayLineup = ApplyTo(edits, m.AwayLineup, mi, MatchSide.Away, entry, season.Settings),
            })],
        };
        var rulings = Edits.Count(e => e.Dnp is not null);
        var name = round.Stage == Stage.Regular ? $"Round {Round}" : round.Name;
        var detail = $"{name}: {Plural(Edits.Count, "score")} updated"
            + (rulings > 0 ? $", {Plural(rulings, "did-not-play ruling")}" : "")
            + (carried.Count > 0 ? $", {Plural(carried.Count, "team")} carried over" : "");
        return new(
            withTeams with { Rounds = [.. withTeams.Rounds.Select(r => r == round ? updated : r)] },
            rulings > 0 ? AuditAction.Ruling : AuditAction.Score,
            detail);
    }

    private static IReadOnlyList<Slot> ApplyTo(IReadOnlyList<ScoreEdit> edits, IReadOnlyList<Slot> slots, int match, MatchSide side, IScoreEntry entry, SeasonSettings settings) =>
        [.. slots.Select((slot, si) =>
        {
            var edit = edits.FirstOrDefault(e => e.Match == match && e.Side == side && e.Slot == si);
            if (edit is null)
            {
                return slot;
            }

            var next = entry.Apply(slot, edit, settings);
            return edit.Dnp is { } dnp ? next with { Dnp = dnp ? true : null } : next;
        })];

    private static string Plural(int n, string noun) => string.Create(CultureInfo.InvariantCulture, $"{n} {noun}{(n == 1 ? "" : "s")}");
}

public sealed record SetRoundLock(int Round, bool Locked) : ISeasonCommand
{
    public CommandResult Apply(Season season)
    {
        IReadOnlyList<int> locked = Locked
            ? [.. season.LockedRounds.Append(Round).Distinct().Order()]
            : [.. season.LockedRounds.Where(r => r != Round)];
        return new(season with { LockedRounds = locked }, AuditAction.RoundLock, $"Round {Round} {(Locked ? "locked" : "unlocked")}");
    }
}

public sealed record CreateSeason(int Year, IReadOnlyList<string> ReturningCoachIds, IReadOnlyList<string> NewCoachNames, bool CopyRules, bool CopyPlayers)
    : ISeasonCommand
{
    /// <summary>Rules a brand-new league starts with (the 2026 rules, with stats entered).</summary>
    public static SeasonSettings DefaultSettings { get; } = new(
        EntryFee: 125,
        SowAmount: 10,
        PrizeSplit: [0.6m, 0.3m, 0.1m],
        PointsWin: 4,
        PointsDraw: 2,
        PointsBye: 4,
        FinalsFormat: FinalsFormat.Top4,
        DrawnFinal: DrawnFinal.HigherSeed,
        DraftRounds: 20,
        TeamScoring: TeamScoring.BestOf,
        ChangesAllowed: 5,
        Slots: [SlotCode.F, SlotCode.F, SlotCode.F, SlotCode.M, SlotCode.M, SlotCode.M, SlotCode.T, SlotCode.R, SlotCode.EF, SlotCode.EM, SlotCode.ET, SlotCode.ER])
    {
        ScoreEntry = ScoreEntry.Stats,
    };

    /// <summary>Former coaches who sat out the previous season and come back in this one.</summary>
    public IReadOnlyList<string> FormerPersonIds { get; init; } = [];

    /// <summary>Everyone who has coached in the league. The service fills this in; a request can't.</summary>
    [JsonIgnore]
    public IReadOnlyList<LeaguePerson> People { get; init; } = [];

    /// <summary>Starts a season from <paramref name="season"/>, the previous one.</summary>
    public CommandResult Apply(Season season)
    {
        var taken = LeaguePeople.TakenIds(season, People);
        var returning = season.Coaches.Where(c => ReturningCoachIds.Contains(c.Id)).Select(c => (c.Id, c.PersonId, c.Name)).ToList();
        foreach (var personId in FormerPersonIds.Where(id => returning.All(r => r.PersonId != id)))
        {
            var person = People.FirstOrDefault(p => p.PersonId == personId) ?? throw new CommandException("No such former coach.");
            var id = returning.Any(r => r.Id == person.CoachId) ? LeaguePeople.UniqueId(person.Name, taken) : person.CoachId;
            taken.Add(id);
            returning.Add((id, person.PersonId, person.Name));
        }

        var added = new List<(string Id, string PersonId, string Name)>();
        foreach (var name in NewCoachNames.Select(n => n.Trim()).Where(n => n.Length > 0))
        {
            if (returning.Concat(added).Any(c => string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase)))
            {
                throw new CommandException($"Two coaches are called {name}.");
            }

            LeaguePeople.RequireNewName(name, People);
            var id = LeaguePeople.UniqueId(name, taken);
            taken.Add(id);
            added.Add((id, id, name));
        }

        var coaches = returning.Concat(added).Select((c, i) => new Coach(c.Id, c.PersonId, c.Name, i + 1, 0, false)).ToList();
        if (coaches.Count < 2)
        {
            throw new CommandException("A season needs at least two coaches.");
        }

        if (coaches.DistinctBy(c => c.Id).Count() != coaches.Count)
        {
            throw new CommandException("Two coaches have the same id. Rename one of them first.");
        }

        var next = new Season(
            Year,
            SeasonStatus.Setup,
            [],
            // New seasons enter stats; a copy keeps last season's points per stat.
            CopyRules ? season.Settings with { ScoreEntry = ScoreEntry.Stats } : DefaultSettings,
            coaches,
            [],
            coaches.ToDictionary(c => c.Id, IReadOnlyList<ListEntry> (_) => []),
            CopyPlayers ? season.Players : [],
            season.HonourRoll,
            season.Records,
            []);
        return new(next, AuditAction.Settings, $"{Year} season started with {coaches.Count} coaches");
    }
}
