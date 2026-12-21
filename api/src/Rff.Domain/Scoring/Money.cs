using Rff.Domain.Finals;

namespace Rff.Domain.Scoring;

public sealed record MoneyRow(Coach Coach, decimal Entry, decimal SowMoney, decimal Prize, decimal Winnings, decimal Balance);

public sealed record MoneySummary(IReadOnlyList<MoneyRow> Rows, decimal Pool, decimal PrizePool, IReadOnlyList<decimal> Prizes);

public static class Money
{
    /// <summary>
    /// Pool = coaches × entry. Prize pool = pool less every regular round's SOW prize, split by the
    /// season's prize split (rounded to whole dollars). Balance = owed carried over − entry + SOW + prize.
    /// </summary>
    public static MoneySummary Of(Season season)
    {
        var rules = season.Settings;
        var pool = season.Coaches.Count * rules.EntryFee;
        var prizePool = pool - (season.RegularRounds.Count() * rules.SowAmount);
        var prizes = rules.PrizeSplit.Select(p => Math.Round(prizePool * p, MidpointRounding.AwayFromZero)).ToList();
        var placings = FinalsFormats.For(rules.FinalsFormat).Placings(season);
        var finishers = new[] { placings.First, placings.Second, placings.Third };
        var sow = Ladder.Of(season).ToDictionary(r => r.Coach.Id, r => r.Sow);

        var rows = season.Coaches.Select(c =>
        {
            var sowMoney = sow[c.Id] * rules.SowAmount;
            var place = Array.IndexOf(finishers, c.Id);
            var prize = place >= 0 && place < prizes.Count ? prizes[place] : 0;
            return new MoneyRow(c, rules.EntryFee, sowMoney, prize, sowMoney + prize, c.Owed - rules.EntryFee + sowMoney + prize);
        });
        return new MoneySummary([.. rows.OrderByDescending(r => r.Winnings)], pool, prizePool, prizes);
    }
}
