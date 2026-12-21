using Rff.Domain.Players;

namespace Rff.Domain.Tests;

public class AflImportTests
{
    [Fact]
    public void Reads_codes_club_names_the_old_style_and_csv_headers()
    {
        var result = AflImport.Parse("player,club\nNick Smith, COL\nMax Jones (Melbourne)\nSam Lee\tGold Coast\nAl Bee (Greater Western Sydney) \nBad Line\nTom Nobody, Nowhere\nNick Smith, COL");
        Assert.Equal(
            [new PoolPlayer("Nick Smith", "COL"), new("Max Jones", "MEL"), new("Sam Lee", "GCS"), new("Al Bee", "GWS")],
            result.Rows);
        Assert.Equal(["Expected \"Name, CLUB\"", "Unknown club \"Nowhere\"", "Listed twice"], result.Errors.Select(e => e.Reason));
        Assert.Equal(6, result.Errors[0].Line);
    }

    [Fact]
    public void Diffs_against_the_pool_and_keeps_listed_players_that_drop_out()
    {
        var season = TestSeason.Build();
        var listed = season.Lists["alex"][0];
        var keep = season.Players.Where(p => p.Player != listed.Player).Take(50).ToList();
        var traded = keep[0] with { Club = keep[0].Club == "SYD" ? "GEE" : "SYD" };
        IReadOnlyList<PoolPlayer> rows = [traded, .. keep.Skip(1), new("Brand New", "RIC")];

        var diff = AflImport.Diff(season, rows);
        Assert.Equal([new PoolPlayer("Brand New", "RIC")], diff.Added);
        Assert.Single(diff.Moved);
        Assert.True(diff.Removed.Single(r => r.Player == listed.Player).OnList);

        var next = new ImportPlayers(rows).Apply(season).Season;
        Assert.Contains(next.Players, p => p.Player == listed.Player);
        Assert.Contains(next.Players, p => p.Player == "Brand New");
        var tradedOnList = next.Lists.Values.SelectMany(l => l).SingleOrDefault(e => e.Player == traded.Player);
        Assert.True(tradedOnList is null || tradedOnList.Club == traded.Club);
    }
}
