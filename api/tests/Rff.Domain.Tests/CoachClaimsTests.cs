using Rff.Domain.Commands;

namespace Rff.Domain.Tests;

public class CoachClaimsTests
{
    private static Season With(Season season, string coachId, Func<Coach, Coach> change) =>
        season with { Coaches = [.. season.Coaches.Select(c => c.Id == coachId ? change(c) : c)] };

    [Fact]
    public void Coaches_without_a_sign_in_can_be_claimed_but_admins_cannot()
    {
        var season = With(With(TestSeason.Build(), "alex", c => c with { Email = "alex@example.com" }), "billie", c => c with { IsAdmin = true });

        Assert.Equal([new UnclaimedCoach(season.Year, "casey", "Casey"), new UnclaimedCoach(season.Year, "drew", "Drew")], CoachClaims.Unclaimed([season.Head]));
    }

    [Fact]
    public void A_sign_in_or_being_an_admin_counts_from_any_season()
    {
        var past = TestSeason.Build() with { Year = 2029, Status = SeasonStatus.Complete };
        past = With(With(past, "alex", c => c with { Email = "alex@example.com" }), "billie", c => c with { IsAdmin = true });

        Assert.Equal(["Casey", "Drew"], CoachClaims.Unclaimed([past.Head, TestSeason.Setup().Head]).Select(c => c.Name));
    }

    [Fact]
    public void People_are_offered_once_and_only_from_the_latest_season_or_one_still_going()
    {
        var setup = TestSeason.Setup();
        setup = setup with { Coaches = [.. setup.Coaches.Where(c => c.Id != "drew")] };
        var playing = TestSeason.Build();
        var over = playing with { Status = SeasonStatus.Complete };

        // Drew only coached in the earlier season.
        Assert.Equal([(2031, "alex"), (2031, "billie"), (2031, "casey"), (2030, "drew")], CoachClaims.Unclaimed([playing.Head, setup.Head]).Select(c => (c.Year, c.CoachId)));
        Assert.Equal(["alex", "billie", "casey"], CoachClaims.Unclaimed([over.Head, setup.Head]).Select(c => c.CoachId));
        Assert.Equal(4, CoachClaims.Unclaimed([over.Head]).Count);
        Assert.Empty(CoachClaims.Unclaimed([]));
    }

    [Fact]
    public void A_claim_links_the_sign_in_and_nothing_else()
    {
        var season = TestSeason.Build();

        var result = new ClaimCoach("casey", "casey@example.com").Apply(season);

        Assert.Equal("Casey signed in and claimed their coach", result.Detail);
        Assert.Equal([null, null, "casey@example.com", null], result.Season.Coaches.Select(c => c.Email));
        Assert.Same(season.Rounds, result.Season.Rounds);
        Assert.Same(season.Lists, result.Season.Lists);
    }

    [Fact]
    public void A_claim_is_refused_for_a_coach_who_is_taken_or_an_admin()
    {
        var season = With(With(TestSeason.Build(), "alex", c => c with { Email = "alex@example.com" }), "billie", c => c with { IsAdmin = true });

        Assert.Contains("already linked", Assert.Throws<CommandException>(() => new ClaimCoach("alex", "x@example.com").Apply(season)).Message, StringComparison.Ordinal);
        Assert.Contains("is an admin", Assert.Throws<CommandException>(() => new ClaimCoach("billie", "x@example.com").Apply(season)).Message, StringComparison.Ordinal);
        Assert.Throws<CommandException>(() => new ClaimCoach("nobody", "x@example.com").Apply(season));
    }

    [Fact]
    public void A_reset_takes_the_sign_in_off_so_the_coach_can_be_claimed_again()
    {
        var season = new ClaimCoach("casey", "casey@example.com").Apply(TestSeason.Build()).Season;

        var result = new ResetSignIn("casey").Apply(season);

        Assert.Equal("Casey's sign-in reset", result.Detail);
        Assert.Contains(CoachClaims.Unclaimed([result.Season.Head]), c => c.CoachId == "casey");
        Assert.Throws<CommandException>(() => new ResetSignIn("casey").Apply(result.Season));
    }

    [Fact]
    public void An_admin_cannot_link_one_sign_in_to_two_coaches()
    {
        var season = new ClaimCoach("casey", "casey@example.com").Apply(TestSeason.Build()).Season;

        var refused = Assert.Throws<CommandException>(() => new UpdateCoach("drew", new CoachPatch(Email: " Casey@Example.com ")).Apply(season));

        Assert.Equal("That sign-in is linked to Casey. Reset theirs first.", refused.Message);
        Assert.Equal("Casey's sign-in linked", new UpdateCoach("casey", new CoachPatch(Email: "casey@example.com")).Apply(season).Detail);
    }
}
