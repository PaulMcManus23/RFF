namespace Rff.Domain.Scoring;

/// <summary>A slot after scoring: whether it counts, and which slot an emergency stood in for.</summary>
public sealed record ScoredSlot(Slot Slot, bool Counts, int? ReplacedBy = null, int? Replaces = null);

public sealed record ScoredLineup(int Total, IReadOnlyList<ScoredSlot> Slots);

/// <summary>One way of turning a named team into a weekly score (strategy).</summary>
public interface ILineupScorer
{
    ScoredLineup Score(IReadOnlyList<Slot> slots);
}

public static class LineupScorers
{
    private static readonly Dictionary<TeamScoring, ILineupScorer> Scorers = new()
    {
        [TeamScoring.Emergencies] = new EmergenciesScorer(),
        [TeamScoring.BestOf] = new BestOfScorer(),
    };

    public static ILineupScorer For(TeamScoring scoring) => Scorers[scoring];

    public static ScoredLineup Score(IReadOnlyList<Slot> slots, TeamScoring scoring) => For(scoring).Score(slots);
}

/// <summary>Mutable working state shared by the scorers; never leaves this file.</summary>
internal sealed class LineupSheet(IReadOnlyList<Slot> slots)
{
    public IReadOnlyList<Slot> Slots { get; } = slots;
    public bool[] Counts { get; } = new bool[slots.Count];
    public int?[] ReplacedBy { get; } = new int?[slots.Count];
    public int?[] Replaces { get; } = new int?[slots.Count];
    public int Total { get; private set; }

    public void Count(int index)
    {
        Counts[index] = true;
        Total += Slots[index].Points ?? 0;
    }

    /// <summary>Whether the slot is a starter at the position, or any starter when it's null.</summary>
    public bool IsStarterAt(int index, Position? position) =>
        !Slots[index].Pos.IsEmergency() && (position is null || Slots[index].Pos.Position() == position);

    /// <summary>Records that an emergency stands in for the first starter at its position matching <paramref name="isOut"/>.</summary>
    public bool StandIn(int emergency, Func<int, bool> isOut)
    {
        var position = Slots[emergency].Pos.Position();
        for (var i = 0; i < Slots.Count; i++)
        {
            if (!IsStarterAt(i, position) || ReplacedBy[i] is not null || !isOut(i))
            {
                continue;
            }

            ReplacedBy[i] = emergency;
            Replaces[emergency] = i;
            return true;
        }

        return false;
    }

    public ScoredLineup Result() => new(
        Total,
        [.. Slots.Select((s, i) => new ScoredSlot(s, Counts[i], ReplacedBy[i], Replaces[i]))]);
}

/// <summary>
/// Starters score; an emergency replaces the first starter in its position who did not play (or the
/// first in any position, for <see cref="SlotCode.EA"/>).
/// </summary>
public sealed class EmergenciesScorer : ILineupScorer
{
    public ScoredLineup Score(IReadOnlyList<Slot> slots)
    {
        var sheet = new LineupSheet(slots);
        for (var i = 0; i < slots.Count; i++)
        {
            if (!slots[i].Pos.IsEmergency() && slots[i].Played)
            {
                sheet.Count(i);
            }
        }

        for (var e = 0; e < slots.Count; e++)
        {
            if (slots[e].Pos.IsEmergency() && slots[e].Played && sheet.StandIn(e, i => !slots[i].Played))
            {
                sheet.Count(e);
            }
        }

        return sheet.Result();
    }
}

/// <summary>
/// At each position the top N scores count, where N is the number of starters there,
/// from the starters plus that position's emergency. Ties go to the starter. An emergency for any
/// position (<see cref="SlotCode.EA"/>) has no pool to be best of, so it never counts here.
/// </summary>
public sealed class BestOfScorer : ILineupScorer
{
    public ScoredLineup Score(IReadOnlyList<Slot> slots)
    {
        var sheet = new LineupSheet(slots);
        var positions = slots.Where(s => !s.Pos.IsEmergency()).Select(s => s.Pos.Position()).Distinct();
        foreach (var position in positions)
        {
            var seats = Enumerable.Range(0, slots.Count).Count(i => sheet.IsStarterAt(i, position));
            var best = Enumerable.Range(0, slots.Count)
                .Where(i => slots[i].Pos.Position() == position && slots[i].Played)
                .OrderByDescending(i => slots[i].Points)
                .ThenBy(i => slots[i].Pos.IsEmergency())
                .Take(seats);
            foreach (var i in best)
            {
                sheet.Count(i);
            }

            // For display: a counting emergency stands in for the starter that dropped out.
            for (var e = 0; e < slots.Count; e++)
            {
                if (slots[e].Pos.IsEmergency() && slots[e].Pos.Position() == position && sheet.Counts[e])
                {
                    sheet.StandIn(e, i => !sheet.Counts[i]);
                }
            }
        }

        return sheet.Result();
    }
}
