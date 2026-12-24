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

    [Fact]
    public void Takes_two_players_with_the_same_name_at_different_clubs()
    {
        var result = AflImport.Parse("Max King, STK\nMax King, SYD\nmax king, STK");
        Assert.Equal([new PoolPlayer("Max King", "STK"), new("Max King", "SYD")], result.Rows);
        Assert.Equal(["Listed twice"], result.Errors.Select(e => e.Reason));
    }

    [Fact]
    public void Matches_namesakes_on_club_and_trades_the_one_that_moved()
    {
        var template = TestSeason.Build().Lists["alex"][0];
        var season = TestSeason.Build() with
        {
            Players = [new("Max King", "STK"), new("Max King", "SYD")],
            Lists = new Dictionary<string, IReadOnlyList<ListEntry>>
            {
                ["alex"] = [template with { Player = "Max King", Club = "STK" }, template with { Player = "Max King", Club = "SYD" }],
            },
        };

        var same = AflImport.Diff(season, season.Players);
        Assert.Equal(2, same.Unchanged);
        Assert.Empty(same.Added);
        Assert.Empty(same.Moved);
        Assert.Empty(same.Removed);

        IReadOnlyList<PoolPlayer> rows = [new("Max King", "STK"), new("Max King", "GEE")];
        Assert.Equal([new MovedPlayer("Max King", "SYD", "GEE")], AflImport.Diff(season, rows).Moved);
        var next = new ImportPlayers(rows).Apply(season).Season;
        Assert.Equal(["STK", "GEE"], next.Lists["alex"].Select(e => e.Club));
    }

    [Fact]
    public void Adds_a_namesake_rather_than_guessing_which_one_was_traded()
    {
        var season = TestSeason.Build() with { Players = [new("Max King", "SYD")], Lists = new Dictionary<string, IReadOnlyList<ListEntry>>() };
        var diff = AflImport.Diff(season, [new("Max King", "STK"), new("Max King", "GEE")]);
        Assert.Equal(2, diff.Added.Count);
        Assert.Empty(diff.Moved);
        Assert.Equal([new RemovedPlayer("Max King", "SYD", false)], diff.Removed);
    }

    private static Season SeasonWith(params PoolPlayer[] players)
    {
        var season = TestSeason.Build();
        var template = season.Lists["alex"][0];
        return season with
        {
            Players = players,
            Lists = new Dictionary<string, IReadOnlyList<ListEntry>> { ["alex"] = [.. players.Select(p => template with { Player = p.Player, Club = p.Club })] },
        };
    }

    private static PoolPlayer Afl(string player, string club, int id) => new(player, club) { AflId = id };

    [Fact]
    public void Adds_afl_ids_and_says_how_many()
    {
        var result = new ImportPlayers([Afl("Sam Lee", "GCS", 7)]).Apply(SeasonWith(new PoolPlayer("Sam Lee", "GCS")));
        Assert.Equal([Afl("Sam Lee", "GCS", 7)], result.Season.Players);
        Assert.Equal("AFL lists imported: 0 new, 0 changed club, 0 removed, 1 linked to their AFL profile", result.Detail);
    }

    [Fact]
    public void Keeps_known_ids_when_a_pasted_list_has_none()
    {
        var season = SeasonWith(Afl("Sam Lee", "GCS", 7), Afl("Max Jones", "MEL", 8), Afl("Al Bee", "GWS", 9));
        var next = new ImportPlayers([new("Sam Lee", "GCS"), new("Max Jones", "SYD")]).Apply(season).Season;
        Assert.Equal([Afl("Sam Lee", "GCS", 7), Afl("Max Jones", "SYD", 8), Afl("Al Bee", "GWS", 9)], next.Players);
    }

    [Fact]
    public void Matches_the_afls_spelling_keeps_ours_and_then_follows_the_id()
    {
        var season = SeasonWith(new PoolPlayer("Cam Reyner", "BRI"));
        IReadOnlyList<PoolPlayer> rows = [Afl("Cameron Reyner", "BRI", 7)];
        var diff = AflImport.Diff(season, rows);
        Assert.Equal([new RespelledPlayer("Cam Reyner", "Cameron Reyner")], diff.Respelled);
        Assert.Equal(1, diff.Unchanged);
        Assert.Empty(diff.Added);
        Assert.Empty(diff.Removed);

        var next = new ImportPlayers(rows).Apply(season).Season;
        Assert.Equal([Afl("Cam Reyner", "BRI", 7)], next.Players);

        var traded = new ImportPlayers([Afl("Cameron Reyner", "SYD", 7)]).Apply(next).Season;
        Assert.Equal([Afl("Cam Reyner", "SYD", 7)], traded.Players);
        Assert.Equal(("Cam Reyner", "SYD"), (traded.Lists["alex"][0].Player, traded.Lists["alex"][0].Club));
    }

    [Fact]
    public void Does_not_guess_a_spelling_two_players_could_have_or_without_ids()
    {
        var season = SeasonWith(new PoolPlayer("Jo Smith", "BRI"));
        Assert.Equal(2, AflImport.Diff(season, [Afl("John Smith", "BRI", 1), Afl("Jack Smith", "BRI", 2)]).Added.Count);
        Assert.Single(AflImport.Diff(season, [new("John Smith", "BRI")]).Added);
    }

    [Fact]
    public void Tells_namesakes_apart_by_id()
    {
        var season = SeasonWith(Afl("Max King", "STK", 1), Afl("Max King", "SYD", 2));
        var next = new ImportPlayers([Afl("Max King", "SYD", 1), Afl("Max King", "GEE", 2)]).Apply(season).Season;
        Assert.Equal(["SYD", "GEE"], next.Lists["alex"].Select(e => e.Club));
    }

    [Fact]
    public void Writes_the_id_as_the_web_app_spells_it() =>
        Assert.Contains("\"aflId\":7", Rff.Domain.Serialization.SeasonJson.Write(SeasonWith(Afl("Sam Lee", "GCS", 7))), StringComparison.Ordinal);
}
