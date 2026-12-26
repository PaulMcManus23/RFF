using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Tests;

namespace Rff.Application.Tests;

/// <summary>People saving at the same moment: every change stays, or the second person is told.</summary>
public sealed class SavingTogetherTests
{
    private static readonly LeagueUser Admin = new("owner@example.com", "Owner");

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static LeagueService Service(ISeasonStore store) =>
        new(store, new FakeTimeProvider(new DateTimeOffset(2030, 4, 1, 9, 0, 0, TimeSpan.Zero)), Options.Create(new LeagueOptions { AdminEmails = [Admin.Email] }));

    [Fact]
    public async Task Everyones_scores_stay_when_they_save_at_once()
    {
        var store = new InMemorySeasonStore([TestSeason.Build()]);
        var service = Service(new SlowStore(store));

        await Task.WhenAll(Enumerable.Range(0, 8).Select(slot =>
            Task.Run(() => service.RunAsync(2030, Admin, new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, slot) { Points = 100 + slot, Was = new() }]), Ct), Ct)));

        var season = (await store.GetAsync(2030, Ct))!.Season;
        Assert.Equal(Enumerable.Range(100, 8), season.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup.Take(8).Select(s => s.Points!.Value));
        Assert.Equal(8, season.Audit.Count);
    }

    [Fact]
    public async Task Rules_run_again_on_what_was_saved_first()
    {
        // The last pick of a round: the same coach has the next one too.
        var store = new InMemorySeasonStore([TestSeason.Drafting(3, 3)]);
        var next = DraftRules.State((await store.GetAsync(2031, Ct))!.Season).Next!;
        var free = TestSeason.Player(90);
        var rival = new RivalStore(store, league => league.RunAsync(2031, Admin, new MakePick(next.CoachId, free, next.Overall), Ct));

        // Two admins make the same pick: the second is told, not given the coach's next one.
        await Assert.ThrowsAsync<ChangedException>(() => Service(rival).RunAsync(2031, Admin, new MakePick(next.CoachId, TestSeason.Player(91), next.Overall), Ct));

        Assert.Equal(4, DraftRules.State((await store.GetAsync(2031, Ct))!.Season).Picks.Count);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Two_undos_at_once_take_back_one_pick(bool named)
    {
        var store = new InMemorySeasonStore([TestSeason.Drafting(6, 3)]);
        var last = DraftRules.State((await store.GetAsync(2031, Ct))!.Season).Picks[^1];
        var undo = named ? new UndoPick(last.Overall, last.Player) : new UndoPick();
        var rival = new RivalStore(store, league => league.RunAsync(2031, Admin, undo, Ct));

        var refused = await Assert.ThrowsAnyAsync<Exception>(() => Service(rival).RunAsync(2031, Admin, undo, Ct));

        Assert.True(refused is ChangedException or ConflictException);
        Assert.Equal(5, DraftRules.State((await store.GetAsync(2031, Ct))!.Season).Picks.Count);
    }

    [Fact]
    public async Task A_change_that_doesnt_say_what_it_saw_is_refused_rather_than_run_again()
    {
        var store = new InMemorySeasonStore([TestSeason.Build()]);
        var season = (await store.GetAsync(2030, Ct))!.Season;
        var rival = new RivalStore(store, league => league.RunAsync(2030, Admin, new UpdateCoach("alex", new CoachPatch(Paid: true)), Ct));
        var settings = season.Settings with { ChangesAllowed = 5 };

        // An app from before this was sent: its settings would put back whatever the other person changed.
        await Assert.ThrowsAsync<ConflictException>(() => Service(rival).RunAsync(2030, Admin, new SaveSettings(settings, season.Status), Ct));

        var saved = await Service(new RivalStore(store, league => league.RunAsync(2030, Admin, new UpdateCoach("billie", new CoachPatch(Paid: true)), Ct)))
            .RunAsync(2030, Admin, new SaveSettings(settings, season.Status, new SettingsSeen(season.Settings, season.Status)), Ct);
        Assert.Equal((5, true), (saved.Settings.ChangesAllowed, saved.Coaches.Single(c => c.Id == "billie").Paid));
    }

    [Fact]
    public async Task A_rename_and_a_new_score_both_stay()
    {
        var store = new InMemorySeasonStore([TestSeason.Build()]);
        var rival = new RivalStore(store, league => league.RunAsync(2030, Admin, new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 99 }]), Ct));

        var saved = await Service(rival).RenameCoachAsync(2030, Admin, "alex", "Alexander", Ct);

        Assert.Equal("Alexander", saved.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal(99, saved.Rounds.Single(r => r.Number == 3).Matches[0].HomeLineup[0].Points);
    }

    /// <summary>Gives everyone time to read the same season before anyone saves.</summary>
    private sealed class SlowStore(ISeasonStore inner) : PassThroughStore(inner)
    {
        public override async Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken)
        {
            var season = await base.GetAsync(year, cancellationToken);
            await Task.Delay(5, cancellationToken);
            return season;
        }
    }

    /// <summary>Someone else saves <paramref name="first"/> between the first read and the first save.</summary>
    private sealed class RivalStore(ISeasonStore inner, Func<LeagueService, Task> first) : PassThroughStore(inner)
    {
        private bool done;

        public override async Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken)
        {
            await RivalAsync();
            return await base.SaveAsync(current, updated, cancellationToken);
        }

        public override async Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken)
        {
            await RivalAsync();
            return await base.SaveAllAsync(changes, cancellationToken);
        }

        private async Task RivalAsync()
        {
            if (!done)
            {
                done = true;
                await first(Service(Inner));
            }
        }
    }

    private abstract class PassThroughStore(ISeasonStore inner) : ISeasonStore
    {
        protected ISeasonStore Inner { get; } = inner;

        public Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken) => Inner.YearsAsync(cancellationToken);

        public Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken) => Inner.HeadsAsync(cancellationToken);

        public virtual Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken) => Inner.GetAsync(year, cancellationToken);

        public Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken) => Inner.AddAsync(season, cancellationToken);

        public virtual Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken) => Inner.SaveAsync(current, updated, cancellationToken);

        public virtual Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken) => Inner.SaveAllAsync(changes, cancellationToken);

        public Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken) => Inner.IsMemberAsync(email, cancellationToken);
    }
}
