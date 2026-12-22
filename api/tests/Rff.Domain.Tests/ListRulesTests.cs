using Rff.Domain.Lists;

namespace Rff.Domain.Tests;

public class ListRulesTests
{
    private readonly Season season = TestSeason.Build();

    private static PoolPlayer Free(Season s) => ListRules.AvailablePlayers(s)[0];

    [Fact]
    public void Excludes_every_listed_and_delisted_player_from_the_available_pool()
    {
        var available = ListRules.AvailablePlayers(season);
        Assert.Equal(100 - 80 - 2, available.Count);
        Assert.DoesNotContain(available, p => p.Player == TestSeason.Player(3).Player);
    }

    [Fact]
    public void Delists_the_outgoing_player_and_adds_the_replacement_as_the_next_D_pick()
    {
        var incoming = Free(season);
        var result = new ChangeList("billie", "1", incoming, FromRound: 3).Apply(season);
        var list = result.Season.Lists["billie"];
        Assert.True(list.Single(p => p.Pick == "1").Delisted);
        Assert.Equal(new ListEntry("D1", incoming.Player, incoming.Club, true) { Replaces = list[0].Player, FromRound = 3 }, list[^1]);
        Assert.Equal(AuditAction.ListChange, result.Action);
        Assert.Contains(incoming.Player, result.Detail, StringComparison.Ordinal);
        Assert.DoesNotContain(ListRules.AvailablePlayers(result.Season), p => p.Player == list[0].Player);
    }

    [Fact]
    public void Refuses_a_player_who_is_already_taken() =>
        Assert.Throws<ListChangeException>(() => new ChangeList("billie", "2", TestSeason.Player(41), 3).Apply(season));

    [Fact]
    public void Refuses_a_player_already_delisted()
    {
        var error = Assert.Throws<ListChangeException>(() => new ChangeList("alex", "3", Free(season), 3).Apply(season));
        Assert.Contains("already delisted", error.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(99)]
    public void Refuses_a_round_the_season_does_not_have(int round)
    {
        var error = Assert.Throws<ListChangeException>(() => new ChangeList("billie", "1", Free(season), round).Apply(season));
        Assert.Equal($"2030 has no round {round}.", error.Message);
    }

    [Fact]
    public void Refuses_a_player_outside_the_season_pool() =>
        Assert.Throws<ListChangeException>(() => new ChangeList("billie", "2", new PoolPlayer("Nobody", "COL"), 3).Apply(season));

    [Fact]
    public void Stops_at_the_season_limit_unless_an_admin_overrides()
    {
        var s = season;
        while (ListRules.ChangesLeft(s, "drew") > 0)
        {
            var outPick = s.Lists["drew"].First(p => p.Delisted != true).Pick;
            s = new ChangeList("drew", outPick, Free(s), 3).Apply(s).Season;
        }

        var change = new ChangeList("drew", s.Lists["drew"].First(p => p.Delisted != true).Pick, Free(s), 3);
        Assert.Throws<ListChangeException>(() => change.Apply(s));
        Assert.EndsWith("(admin override)", (change with { Override = true }).Apply(s).Detail, StringComparison.Ordinal);
    }

    [Fact]
    public void Summarises_a_list()
    {
        var summary = ListRules.Summary(season, "alex");
        Assert.Equal((2, 3, 20), (summary.Used, summary.Left, summary.Active));
        Assert.Equal(4, ListRules.NextRound(season));
    }
}
