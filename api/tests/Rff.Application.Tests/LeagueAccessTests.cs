using System.Runtime.CompilerServices;
using Rff.Domain.Commands;
using Rff.Domain.Draft;
using Rff.Domain.Lineups;
using Rff.Domain.Lists;
using Rff.Domain.Tests;

namespace Rff.Application.Tests;

/// <summary>Who may run which command, straight against <see cref="LeagueAccess"/>.</summary>
public class LeagueAccessTests
{
    private static readonly LeagueOptions Options = new() { AdminEmails = ["owner@example.com"] };
    private static readonly LeagueUser Alex = new("alex@example.com", "Alex S");
    private static readonly LeagueUser Owner = new("owner@example.com", "Owner");
    private static readonly LeagueUser Stranger = new("someone@example.com", "Someone");
    private static readonly PoolPlayer Free = TestSeason.Player(90);

    private static LeagueAccess For(LeagueUser user)
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [season.Coaches[0] with { Email = "alex@example.com" }, .. season.Coaches.Skip(1)] };
        return LeagueAccess.For(season, user, Options);
    }

    /// <summary>Every command the domain defines. A new one that's left out of the access rules is refused even to admins.</summary>
    public static TheoryData<Type> Commands() =>
        [.. typeof(ISeasonCommand).Assembly.GetTypes().Where(t => t is { IsClass: true, IsAbstract: false } && typeof(ISeasonCommand).IsAssignableFrom(t))];

    [Theory]
    [MemberData(nameof(Commands))]
    public void Every_command_has_an_access_rule_that_lets_an_admin_run_it(Type command)
    {
        var instance = (ISeasonCommand)RuntimeHelpers.GetUninitializedObject(command);

        For(Owner).Authorize(instance);
    }

    [Fact]
    public void A_coach_cannot_override_the_lockout_or_the_change_limit_even_for_their_own_team()
    {
        var alex = For(Alex);

        alex.Authorize(new SubmitLineup(2, "alex", []));
        alex.Authorize(new ChangeList("alex", "5", Free, 3));
        Assert.Throws<ForbiddenException>(() => alex.Authorize(new SubmitLineup(2, "alex", [], Override: true)));
        Assert.Throws<ForbiddenException>(() => alex.Authorize(new ChangeList("alex", "5", Free, 3, Override: true)));
    }

    [Fact]
    public void A_coach_acts_only_for_themselves_but_an_admin_for_anyone()
    {
        Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new SubmitLineup(2, "billie", [])));
        Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new ChangeList("billie", "5", Free, 3)));
        Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new MakePick("billie", Free)));

        For(Owner).Authorize(new SubmitLineup(2, "billie", [], Override: true));
        For(Owner).Authorize(new ChangeList("billie", "5", Free, 3, Override: true));
        For(Owner).Authorize(new MakePick("billie", Free));
    }

    [Fact]
    public void Someone_without_a_coach_can_claim_one_but_only_an_admin_can_reset_a_sign_in()
    {
        For(Stranger).Authorize(new ClaimCoach("billie", Stranger.Email));
        For(Owner).Authorize(new ResetSignIn("alex"));

        Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new ClaimCoach("billie", Alex.Email)));
        Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new ResetSignIn("alex")));
        Assert.Throws<ForbiddenException>(() => For(Stranger).Authorize(new ResetSignIn("alex")));
    }

    [Fact]
    public void Someone_outside_the_season_is_told_so_and_a_coach_is_told_it_needs_an_admin()
    {
        var stranger = Assert.Throws<ForbiddenException>(() => For(Stranger).Authorize(new SaveScores(2, [])));
        var coach = Assert.Throws<ForbiddenException>(() => For(Alex).Authorize(new SetRoundLock(2, true)));

        Assert.Equal("You're not a coach in 2030.", stranger.Message);
        Assert.Equal("Only an admin can do that.", coach.Message);
    }

    [Fact]
    public void A_sign_in_matches_its_coach_whatever_the_case_and_spacing()
    {
        var access = For(new LeagueUser("  ALEX@Example.com ", "Alex"));

        Assert.Equal("alex", access.Coach?.Id);
        Assert.False(access.IsAdmin);
        Assert.Equal("Alex", access.DisplayName(Alex));
    }

    [Fact]
    public void An_agent_is_an_admin_with_no_coach_and_never_sees_emails()
    {
        var agent = For(new LeagueUser("alex@example.com", "Claude", IsAgent: true));

        Assert.True(agent.IsAdmin);
        Assert.Null(agent.Coach);
        Assert.All(agent.Visible().Coaches, c => Assert.Null(c.Email));
        Assert.Equal("alex@example.com", For(Owner).Visible().Coaches[0].Email);
    }
}
