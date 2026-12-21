using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Lists;

namespace Rff.Domain.Tests;

/// <summary>
/// A small made-up league for tests: four coaches, three regular rounds, and lists drawn from a
/// pool of 100 players. League data never goes in git; this is not it.
/// </summary>
internal static class TestSeason
{
    public static readonly string[] Coaches = ["alex", "billie", "casey", "drew"];

    private static readonly string[] ClubCodes = ["ADE", "COL", "GEE", "MEL", "SYD"];

    public static IReadOnlyList<SlotCode> Slots => CreateSeason.DefaultSettings.Slots;

    /// <summary>Twelve slots in the standard order with the given points (null = no score).</summary>
    public static IReadOnlyList<Slot> Team(params int?[] points) =>
        [.. Slots.Select((pos, i) => new Slot(pos, $"P{i}", "COL", i < points.Length ? points[i] : null))];

    /// <summary>A team whose eight starters each score <paramref name="each"/>.</summary>
    public static IReadOnlyList<Slot> Scoring(int each) => Team([.. Enumerable.Repeat<int?>(each, 8)]);

    public static Match Game(string home, int homeEach, string away, int awayEach) =>
        new(home, away, Scoring(homeEach), Scoring(awayEach));

    public static Round Regular(int number, params Match[] matches) => new(number, Stage.Regular, $"Round {number}", matches);

    public static PoolPlayer Player(int n) => new($"Player {n}", ClubCodes[n % ClubCodes.Length]);

    /// <summary>
    /// Ladder after three rounds: alex 8 pts (272), casey 8 (208), billie 6 (232), drew 2 (168).
    /// Score of the week: alex twice, casey once.
    /// </summary>
    public static Season Build() => new(
        2030,
        SeasonStatus.InSeason,
        [1],
        CreateSeason.DefaultSettings with { ScoreEntry = ScoreEntry.Points },
        [.. Coaches.Select((id, i) => new Coach(id, id, char.ToUpperInvariant(id[0]) + id[1..], i + 1, 0, false))],
        [
            Regular(1, Game("alex", 13, "billie", 12), Game("casey", 8, "drew", 8)),
            Regular(2, Game("alex", 9, "casey", 11), Game("billie", 10, "drew", 7)),
            Regular(3, Game("alex", 12, "drew", 6), Game("billie", 7, "casey", 7)),
        ],
        Coaches.Select((id, c) => (id, c)).ToDictionary(x => x.id, IReadOnlyList<ListEntry> (x) => ListFor(x.id, x.c)),
        [.. Enumerable.Range(1, 100).Select(Player)],
        [],
        [],
        []);

    /// <summary>20 draft picks each; alex has also made two changes (picks 3 and 4 delisted).</summary>
    private static List<ListEntry> ListFor(string coach, int c)
    {
        var picks = Enumerable.Range(1, 20)
            .Select(pick => (pick, player: Player((c * 20) + pick)))
            .Select(x => new ListEntry($"{x.pick}", x.player.Player, x.player.Club, false) { Delisted = coach == "alex" && x.pick is 3 or 4 ? true : null })
            .ToList();
        if (coach == "alex")
        {
            picks.Add(new ListEntry("D1", Player(81).Player, Player(81).Club, true) { Replaces = Player(3).Player, FromRound = 2 });
            picks.Add(new ListEntry("D2", Player(82).Player, Player(82).Club, true) { Replaces = Player(4).Player, FromRound = 3 });
        }

        return picks;
    }

    /// <summary>The next season being set up: same coaches and pool, empty lists, <paramref name="rounds"/> draft rounds.</summary>
    public static Season Setup(int rounds = 20)
    {
        var season = Build();
        return season with
        {
            Year = 2031,
            Status = SeasonStatus.Setup,
            LockedRounds = [],
            Rounds = [],
            Lists = Coaches.ToDictionary(id => id, IReadOnlyList<ListEntry> (_) => []),
            Settings = season.Settings with { DraftRounds = rounds },
        };
    }

    /// <summary>The draft opened and <paramref name="picks"/> made, each taking the first available player.</summary>
    public static Season Drafting(int picks = 0, int rounds = 20)
    {
        var season = new OpenDraft().Apply(Setup(rounds)).Season;
        for (var i = 0; i < picks; i++)
        {
            season = new MakePick(DraftRules.State(season).Next!.CoachId, ListRules.AvailablePlayers(season)[0]).Apply(season).Season;
        }

        return season;
    }

    public static Season WithFinals(this Season season, params Round[] finals) => season with { Rounds = [.. season.Rounds, .. finals] };
}
