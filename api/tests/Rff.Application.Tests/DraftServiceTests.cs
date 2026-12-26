using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Draft;
using Rff.Domain.Lists;
using Rff.Domain.Tests;

namespace Rff.Application.Tests;

/// <summary>The draft through the service: who may pick, and every change announced live.</summary>
public class DraftServiceTests
{
    private static readonly LeagueUser Alex = new("alex@example.com", "Alex S");
    private static readonly LeagueUser Billie = new("billie@example.com", "Billie T");
    private static readonly LeagueUser Casey = new("casey@example.com", "Casey U");
    private static readonly LeagueUser Stranger = new("someone@example.com", "Someone");

    private readonly RecordingLive live = new();
    private readonly LeagueService service;

    public DraftServiceTests()
    {
        var season = TestSeason.Drafting(1);
        season = season with
        {
            Coaches = [.. season.Coaches.Select(c => c.Id switch
            {
                "alex" => c with { Email = Alex.Email, IsAdmin = true },
                "billie" => c with { Email = Billie.Email },
                "casey" => c with { Email = Casey.Email },
                _ => c,
            })],
        };
        service = new LeagueService(new InMemorySeasonStore([season]), new FakeTimeProvider(), Options.Create(new LeagueOptions()), live);
    }

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private async Task<PoolPlayer> FirstAvailableAsync() => ListRules.AvailablePlayers(await service.GetSeasonAsync(2031, Alex, Ct))[0];

    [Fact]
    public async Task The_coach_on_the_clock_picks_and_everyone_hears_about_it()
    {
        var season = await service.RunAsync(2031, Billie, new MakePick("billie", await FirstAvailableAsync()), Ct);

        Assert.Equal(2, DraftRules.State(season).Picks.Count);
        Assert.Equal("Billie", season.Audit[0].By);
        Assert.Equal([2031], live.Changed);
    }

    [Fact]
    public async Task A_coach_cannot_pick_for_someone_else_but_an_admin_can()
    {
        var player = await FirstAvailableAsync();
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2031, Casey, new MakePick("billie", player), Ct));
        Assert.Empty(live.Changed);

        var season = await service.RunAsync(2031, Alex, new MakePick("billie", player), Ct);
        Assert.Equal(2, DraftRules.State(season).Picks.Count);
    }

    [Fact]
    public async Task Only_an_admin_undoes_a_pick()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2031, Billie, new UndoPick(), Ct));
        var season = await service.RunAsync(2031, Alex, new UndoPick(), Ct);
        Assert.Empty(DraftRules.State(season).Picks);
    }

    [Fact]
    public async Task Only_an_admin_resets_the_draft()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2031, Billie, new ResetDraft(), Ct));
        var season = await service.RunAsync(2031, Alex, new ResetDraft(), Ct);
        Assert.Equal(SeasonStatus.Setup, season.Status);
        Assert.Empty(DraftRules.State(season).Picks);
    }

    [Fact]
    public async Task Members_get_a_live_connection_when_it_is_set_up()
    {
        Assert.Equal("https://live.example/client", (await service.ConnectLiveAsync(Billie, Ct)).Url);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.ConnectLiveAsync(Stranger, Ct));

        var offline = new LeagueService(new InMemorySeasonStore([TestSeason.Drafting()]), new FakeTimeProvider(), Options.Create(new LeagueOptions { AdminEmails = [Alex.Email] }));
        var error = await Assert.ThrowsAsync<NotFoundException>(() => offline.ConnectLiveAsync(Alex, Ct));
        Assert.Equal("Live updates aren't set up.", error.Message);
    }

    private sealed class RecordingLive : ILiveUpdates
    {
        public List<int> Changed { get; } = [];

        public Task<LiveConnection?> ConnectAsync(LeagueUser user, CancellationToken cancellationToken) =>
            Task.FromResult<LiveConnection?>(new LiveConnection("https://live.example/client", "token-for-" + user.Email));

        public Task SeasonChangedAsync(int year, CancellationToken cancellationToken)
        {
            Changed.Add(year);
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task A_planned_position_is_private_and_can_be_cleared()
    {
        var player = await FirstAvailableAsync();
        var audited = (await service.GetSeasonAsync(2031, Alex, Ct)).Audit.Count;
        var plan = new PlannedPosition(player.Player, player.Club, SlotCode.F);

        Assert.Equal([plan], await service.SavePlannedPositionAsync(2031, Billie, plan, Ct));
        Assert.Empty(live.Changed);
        Assert.Equal(audited, (await service.GetSeasonAsync(2031, Alex, Ct)).Audit.Count);
        Assert.Empty(await service.PlannedPositionsAsync(2031, Casey, Ct));
        Assert.Empty(await service.SavePlannedPositionAsync(2031, Billie, plan with { Position = null }, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.PlannedPositionsAsync(2031, new LeagueUser("", "Claude", IsAgent: true), Ct));
    }

    [Fact]
    public async Task Jottings_are_private_and_kept_in_wish_list_order()
    {
        var audited = (await service.GetSeasonAsync(2031, Alex, Ct)).Audit.Count;
        await service.SaveJottingsAsync(2031, Billie, [new("A", "ADE", Wished: true, Rank: 1), new("B", Wished: true, Rank: 2)], Ct);

        var saved = await service.SaveJottingsAsync(2031, Billie, [new("B", Rank: 0.5, Note: "Quick")], Ct);

        Assert.Equal(["B", "A"], saved.Select(j => j.Player));
        Assert.True(saved[0].Wished);
        Assert.Empty(live.Changed);
        Assert.Equal(audited, (await service.GetSeasonAsync(2031, Alex, Ct)).Audit.Count);
        // Alex is an admin, and still sees only their own.
        Assert.Empty(await service.JottingsAsync(2031, Alex, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.JottingsAsync(2031, new LeagueUser("", "Claude", IsAgent: true), Ct));
        await Assert.ThrowsAsync<CommandException>(() => service.SaveJottingsAsync(2031, Billie, [new("")], Ct));
    }
}
