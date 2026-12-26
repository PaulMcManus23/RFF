using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Commands;
using Rff.Domain.Lists;
using Rff.Domain.Tests;

namespace Rff.Application.Tests;

public class LeagueServiceTests
{
    private static readonly LeagueUser Alex = new("alex@example.com", "Alex S");
    private static readonly LeagueUser Billie = new("billie@example.com", "Billie T");
    private static readonly LeagueUser Stranger = new("someone@example.com", "Someone");
    private static readonly LeagueUser Owner = new("owner@example.com", "Owner");

    private readonly FakeTimeProvider clock = new(new DateTimeOffset(2030, 4, 1, 9, 0, 0, TimeSpan.Zero));
    private readonly InMemorySeasonStore store;
    private readonly LeagueService service;

    public LeagueServiceTests()
    {
        var season = TestSeason.Build();
        season = season with
        {
            Coaches = [.. season.Coaches.Select(c => c.Id switch
            {
                "alex" => c with { Email = Alex.Email },
                "billie" => c with { Email = Billie.Email, IsAdmin = true },
                _ => c,
            })],
        };
        store = new InMemorySeasonStore([season]);
        service = new LeagueService(store, clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));
    }

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    /// <summary>The 2030 season and a later one, with Alex in the history of both.</summary>
    private static InMemorySeasonStore TwoSeasons()
    {
        var first = TestSeason.Build() with { HonourRoll = [new(2029, "Alex", "Billie")] };
        first = first with { Coaches = [.. first.Coaches.Select(c => c.Id == "billie" ? c with { IsAdmin = true } : c)] };
        var second = TestSeason.Setup() with { HonourRoll = [new(2029, "Alex", "Billie"), new(2030, "Billie", "Alex")], Records = [new("5", 2030, "Alex", 260)] };
        return new InMemorySeasonStore([first, second]);
    }

    [Fact]
    public async Task A_rename_reaches_every_season_and_its_history()
    {
        var seasons = TwoSeasons();
        var league = new LeagueService(seasons, clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        var viewed = await league.RenameCoachAsync(2030, Owner, "alex", "Alexander", Ct);

        Assert.Equal("Alexander", viewed.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal(new AuditEntry(clock.GetUtcNow(), "Owner", AuditAction.Coaches, "Alex renamed Alexander"), viewed.Audit[0]);
        var later = (await seasons.GetAsync(2031, Ct))!.Season;
        Assert.Equal("Alexander", later.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal(["Alexander", "Billie"], later.HonourRoll.Select(h => h.Winner));
        Assert.Equal("Alexander", later.HonourRoll[1].RunnerUp);
        Assert.Equal("Alexander", later.Records[0].Coach);
    }

    [Fact]
    public async Task A_rename_saves_nothing_unless_every_season_takes_it()
    {
        var seasons = TwoSeasons();
        var league = new LeagueService(seasons, clock, Options.Create(new LeagueOptions()));
        var billie = new LeagueUser(Billie.Email, "Billie");
        var first = (await seasons.GetAsync(2030, Ct))!.Season;
        await seasons.SaveAsync((await seasons.GetAsync(2030, Ct))!, first with { Coaches = [.. first.Coaches.Select(c => c.Id == "billie" ? c with { Email = Billie.Email } : c)] }, Ct);

        // Billie is an admin of 2030 only, and Alex is in 2031 too.
        var refused = await Assert.ThrowsAsync<ForbiddenException>(() => league.RenameCoachAsync(2030, billie, "alex", "Alexander", Ct));
        Assert.Contains("2031", refused.Message, StringComparison.Ordinal);
        await Assert.ThrowsAsync<CommandException>(() => league.RenameCoachAsync(2030, billie, "alex", "Casey", Ct));

        Assert.Equal("Alex", (await seasons.GetAsync(2030, Ct))!.Season.Coaches.Single(c => c.Id == "alex").Name);
    }

    [Fact]
    public async Task Only_league_members_can_read()
    {
        Assert.Equal(2030, (await service.GetSeasonAsync(2030, Alex, Ct)).Year);
        Assert.Equal(2030, (await service.GetSeasonAsync(2030, Owner, Ct)).Year);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetSeasonAsync(2030, Stranger, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetSeasonAsync(1999, Alex, Ct));
    }

    [Fact]
    public async Task Sign_in_emails_are_shown_to_admins_only()
    {
        Assert.All((await service.GetSeasonAsync(2030, Alex, Ct)).Coaches, c => Assert.Null(c.Email));
        Assert.Contains((await service.GetSeasonAsync(2030, Billie, Ct)).Coaches, c => c.Email == Alex.Email);
    }

    [Fact]
    public async Task Any_coach_can_enter_scores_and_the_log_shows_who_and_when()
    {
        var season = await service.RunAsync(2030, Alex, new SaveScores(3, [new ScoreEdit(0, MatchSide.Home, 0) { Points = 1 }]), Ct);
        Assert.Equal(new AuditEntry(clock.GetUtcNow(), "Alex", AuditAction.Score, "Round 3: 1 score updated"), season.Audit[0]);
    }

    [Fact]
    public async Task Coaches_change_their_own_list_and_admins_any()
    {
        var incoming = ListRules.AvailablePlayers(TestSeason.Build())[0];
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2030, Alex, new ChangeList("drew", "1", incoming, 3), Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2030, Alex, new ChangeList("alex", "1", incoming, 3, Override: true), Ct));
        await service.RunAsync(2030, Alex, new ChangeList("alex", "1", incoming, 3), Ct);
        await service.RunAsync(2030, Billie, new ChangeList("drew", "1", ListRules.AvailablePlayers(TestSeason.Build())[1], 3), Ct);
    }

    [Fact]
    public async Task Admin_commands_need_an_admin()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2030, Alex, new SetRoundLock(3, true), Ct));
        Assert.Contains(3, (await service.RunAsync(2030, Billie, new SetRoundLock(3, true), Ct)).LockedRounds);
        Assert.DoesNotContain(3, (await service.RunAsync(2030, Owner, new SetRoundLock(3, false), Ct)).LockedRounds);
    }

    [Fact]
    public async Task A_stale_save_is_refused()
    {
        var stale = (await store.GetAsync(2030, Ct))!;
        await service.RunAsync(2030, Billie, new SetRoundLock(3, true), Ct);
        await Assert.ThrowsAsync<ConflictException>(() => store.SaveAsync(stale, stale.Season, Ct));
    }

    [Fact]
    public async Task A_new_season_keeps_returning_coaches_sign_ins()
    {
        var next = await service.CreateSeasonAsync(2030, Billie, new CreateSeason(2031, ["alex", "billie"], ["Indy"], true, false), Ct);
        Assert.Equal(Alex.Email, next.Coaches.Single(c => c.Id == "alex").Email);
        Assert.True(next.Coaches.Single(c => c.Id == "billie").IsAdmin);
        Assert.Equal([2030, 2031], await service.YearsAsync(Alex, Ct));
        Assert.Equal([new SeasonSummary(2030, SeasonStatus.InSeason), new SeasonSummary(2031, SeasonStatus.Setup)], await service.SeasonsAsync(Alex, Ct));
        await Assert.ThrowsAsync<ConflictException>(() => service.CreateSeasonAsync(2030, Billie, new CreateSeason(2031, ["alex", "billie"], [], true, false), Ct));
    }

    [Fact]
    public async Task The_profile_lists_each_season_role()
    {
        var profile = await service.ProfileAsync(Billie, Ct);
        Assert.True(profile.IsMember);
        Assert.Equal([new MySeason(2030, SeasonStatus.InSeason, "billie", true)], profile.Seasons);
        Assert.False((await service.ProfileAsync(Stranger, Ct)).IsMember);
    }

    [Fact]
    public async Task Previewing_an_import_changes_nothing()
    {
        var preview = await service.PreviewImportAsync(2030, Owner, "Brand New, RIC\nBad line", Ct);
        Assert.Single(preview.Diff.Added);
        Assert.Single(preview.Errors);
        Assert.Equal(100, (await store.GetAsync(2030, Ct))!.Season.Players.Count);
    }

    [Fact]
    public async Task Admins_see_who_has_opened_the_app()
    {
        await service.ProfileAsync(Alex, Ct);
        clock.Advance(TimeSpan.FromMinutes(5));
        await service.ProfileAsync(Alex, Ct);
        clock.Advance(TimeSpan.FromHours(1));
        await service.ProfileAsync(Alex, Ct);
        await service.ProfileAsync(Stranger, Ct);
        await service.ProfileAsync(Owner, Ct);
        await service.ProfileAsync(new LeagueUser("claude", "Claude", IsAgent: true), Ct);

        var visits = await service.VisitsAsync(2030, Billie, Ct);

        // Two opens five minutes apart are one visit; the owner and the assistant aren't strangers.
        Assert.Equal([new CoachVisits("alex", clock.GetUtcNow(), 2)], visits.Coaches);
        Assert.Equal([new UnlinkedVisits(Stranger.Email, clock.GetUtcNow(), 1)], visits.Unlinked);
    }

    [Fact]
    public async Task Only_people_who_are_admins_see_visits()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => service.VisitsAsync(2030, Alex, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.VisitsAsync(2030, Stranger, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.VisitsAsync(2030, new LeagueUser("claude", "Claude", IsAgent: true), Ct));
    }

    [Fact]
    public async Task A_rename_that_meets_a_conflict_changes_no_season()
    {
        var seasons = new RaceStore(TwoSeasons());
        var league = new LeagueService(seasons, clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        // Someone saves 2031 between the rename reading it and saving it.
        seasons.BeforeSaveAll = async () =>
        {
            var later = (await seasons.GetAsync(2031, Ct))!;
            await seasons.SaveAsync(later, later.Season with { LockedRounds = [1] }, Ct);
        };

        await Assert.ThrowsAsync<ConflictException>(() => league.RenameCoachAsync(2030, Owner, "alex", "Alexander", Ct));

        Assert.Equal("Alex", (await seasons.GetAsync(2030, Ct))!.Season.Coaches.Single(c => c.Id == "alex").Name);
        Assert.Equal("Alex", (await seasons.GetAsync(2031, Ct))!.Season.Coaches.Single(c => c.Id == "alex").Name);
    }

    [Fact]
    public async Task Only_league_members_can_rename_and_a_name_stays_one_persons()
    {
        var seasons = TwoSeasons();
        var league = new LeagueService(seasons, clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        // Not even a rename that changes nothing shows a stranger the season.
        await Assert.ThrowsAsync<ForbiddenException>(() => league.RenameCoachAsync(2030, Stranger, "alex", "Alex", Ct));

        // Drew left after 2030; nobody else may take the name while it's on the honour roll and records.
        var later = (await seasons.GetAsync(2031, Ct))!;
        await seasons.SaveAsync(later, later.Season with { Coaches = [.. later.Season.Coaches.Where(c => c.Id != "drew")] }, Ct);
        var refused = await Assert.ThrowsAsync<CommandException>(() => league.RenameCoachAsync(2031, Owner, "alex", "drew", Ct));
        Assert.Equal("Drew is already a coach in the league (2030).", refused.Message);
    }

    [Fact]
    public async Task A_former_coach_rejoins_with_their_sign_in_and_strangers_see_no_one()
    {
        var earlier = TestSeason.Build() with
        {
            Year = 2028,
            Coaches = [new Coach("robin", "robin", "Robin", 1, 0, false) { Email = "robin@example.com" }, new Coach("alex", "alex", "Alex", 2, 0, false)],
        };
        var seasons = new InMemorySeasonStore([earlier, TestSeason.Setup()]);
        var league = new LeagueService(seasons, clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        var people = await league.PeopleAsync(Owner, Ct);
        var season = await league.AddCoachAsync(2031, Owner, new AddCoach(PersonId: "robin"), Ct);

        Assert.Contains(new LeaguePerson("robin", "Robin", "robin", 2028), people);
        var robin = season.Coaches.Single(c => c.PersonId == "robin");
        Assert.Equal(("robin", "robin@example.com"), (robin.Id, robin.Email));
        Assert.Equal("Robin rejoins 2031", season.Audit[0].Detail);
        await Assert.ThrowsAsync<ForbiddenException>(() => league.PeopleAsync(Stranger, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => league.AddCoachAsync(2031, Alex, new AddCoach("Jordan"), Ct));
    }

    [Fact]
    public async Task Someone_new_claims_a_coach_and_is_in_every_season_as_them()
    {
        var league = new LeagueService(TwoSeasons(), clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        // A sign-in without a name goes by its email, which the log must not show.
        var nameless = Stranger with { Name = Stranger.Email };
        Assert.False((await league.ProfileAsync(nameless, Ct)).IsMember);

        // Billie is an admin of 2030, so isn't offered in 2031 either.
        Assert.Equal([(2031, "alex"), (2031, "casey"), (2031, "drew")], (await league.UnclaimedCoachesAsync(Ct)).Select(c => (c.Year, c.CoachId)));
        var season = await league.ClaimCoachAsync(2031, nameless, "casey", Ct);

        Assert.Equal(new AuditEntry(clock.GetUtcNow(), "Casey", AuditAction.Coaches, "Casey signed in and claimed their coach"), season.Audit[0]);
        Assert.All(season.Coaches, c => Assert.Null(c.Email));
        var profile = await league.ProfileAsync(nameless, Ct);
        Assert.True(profile.IsMember);
        Assert.Equal([(2030, "casey", false), (2031, "casey", false)], profile.Seasons.Select(s => (s.Year, s.CoachId, s.IsAdmin)));
        Assert.DoesNotContain(await league.UnclaimedCoachesAsync(Ct), c => c.CoachId == "casey");
    }

    [Fact]
    public async Task A_claim_is_refused_when_either_side_is_already_linked()
    {
        // Alex has a coach already; Alex and Billie are taken; Casey is claimed first by someone else.
        await Assert.ThrowsAsync<ForbiddenException>(() => service.ClaimCoachAsync(2030, Alex, "casey", Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.ClaimCoachAsync(2030, new LeagueUser("claude", "Claude", IsAgent: true), "casey", Ct));

        // A stranger guessing learns nothing: a taken coach, an admin, nobody and no season all read the same.
        var taken = await Assert.ThrowsAsync<CommandException>(() => service.ClaimCoachAsync(2030, Stranger, "alex", Ct));
        var admin = await Assert.ThrowsAsync<CommandException>(() => service.ClaimCoachAsync(2030, Stranger, "billie", Ct));
        var nobody = await Assert.ThrowsAsync<CommandException>(() => service.ClaimCoachAsync(2030, Stranger, "nobody", Ct));
        var noSeason = await Assert.ThrowsAsync<CommandException>(() => service.ClaimCoachAsync(1999, Stranger, "casey", Ct));
        Assert.Single(new[] { taken, admin, nobody, noSeason }.Select(e => e.Message).Distinct());

        await service.ClaimCoachAsync(2030, new LeagueUser("casey@example.com", "Casey"), "casey", Ct);
        await Assert.ThrowsAsync<CommandException>(() => service.ClaimCoachAsync(2030, Stranger, "casey", Ct));
        Assert.False((await service.ProfileAsync(Stranger, Ct)).IsMember);

        // One coach each.
        await service.ClaimCoachAsync(2030, Stranger, "drew", Ct);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.ClaimCoachAsync(2030, Stranger, "casey", Ct));
    }

    [Fact]
    public async Task A_claim_cannot_make_someone_an_admin_of_another_season()
    {
        var league = new LeagueService(TwoSeasons(), clock, Options.Create(new LeagueOptions { AdminEmails = [Owner.Email] }));

        // Billie is only an admin of 2030, but a sign-in is good for every season.
        await Assert.ThrowsAsync<CommandException>(() => league.ClaimCoachAsync(2031, Stranger, "billie", Ct));

        Assert.False((await league.ProfileAsync(Stranger, Ct)).IsMember);
    }

    [Fact]
    public async Task An_admin_resets_a_sign_in_which_shuts_them_out_until_they_claim_again()
    {
        await service.ClaimCoachAsync(2030, Stranger, "casey", Ct);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.RunAsync(2030, Stranger, new ResetSignIn("alex"), Ct));
        var season = await service.RunAsync(2030, Billie, new ResetSignIn("casey"), Ct);

        Assert.Null(season.Coaches.Single(c => c.Id == "casey").Email);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetSeasonAsync(2030, Stranger, Ct));
        await service.ClaimCoachAsync(2030, Stranger, "drew", Ct);
        Assert.Equal("drew", (await service.ProfileAsync(Stranger, Ct)).Seasons.Single().CoachId);
    }

    /// <summary>A store that lets a test change a season just before a multi-season save.</summary>
    private sealed class RaceStore(InMemorySeasonStore inner) : ISeasonStore
    {
        public Func<Task>? BeforeSaveAll { get; set; }

        public Task<IReadOnlyList<int>> YearsAsync(CancellationToken cancellationToken) => inner.YearsAsync(cancellationToken);

        public Task<IReadOnlyList<SeasonHead>> HeadsAsync(CancellationToken cancellationToken) => inner.HeadsAsync(cancellationToken);

        public Task<StoredSeason?> GetAsync(int year, CancellationToken cancellationToken) => inner.GetAsync(year, cancellationToken);

        public Task<StoredSeason> AddAsync(Season season, CancellationToken cancellationToken) => inner.AddAsync(season, cancellationToken);

        public Task<StoredSeason> SaveAsync(StoredSeason current, Season updated, CancellationToken cancellationToken) =>
            inner.SaveAsync(current, updated, cancellationToken);

        public async Task<IReadOnlyList<StoredSeason>> SaveAllAsync(IReadOnlyList<(StoredSeason Current, Season Updated)> changes, CancellationToken cancellationToken)
        {
            if (BeforeSaveAll is { } race)
            {
                await race();
            }

            return await inner.SaveAllAsync(changes, cancellationToken);
        }

        public Task<bool> IsMemberAsync(string email, CancellationToken cancellationToken) => inner.IsMemberAsync(email, cancellationToken);
    }
}
