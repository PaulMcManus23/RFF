using Rff.Domain.Commands;
using static Rff.Domain.Tests.TestSeason;

namespace Rff.Domain.Tests;

/// <summary>Coach ids across seasons: new coaches never reuse one, and former coaches rejoin as themselves.</summary>
public class LeaguePeopleTests
{
    // Robin coached in 2028 and sat out since; Alex was renamed Sam in 2030 but keeps the id "alex".
    private static readonly IReadOnlyList<LeaguePerson> People =
    [
        new("alex", "Sam", "alex", 2030),
        new("billie", "Billie", "billie", 2030),
        new("casey", "Casey", "casey", 2030),
        new("drew", "Drew", "drew", 2030),
        new("robin", "Robin", "robin", 2028),
    ];

    /// <summary>2031 being set up, with Alex (now Sam) back.</summary>
    private static Season Next() => Setup() with { Coaches = [.. Setup().Coaches.Select(c => c.Id == "alex" ? c with { Name = "Sam" } : c)] };

    [Theory]
    [InlineData("Jo Smith", "jo-smith")]
    [InlineData("  Jo-Smith. ", "jo-smith")]
    [InlineData("Zoë O'Neil", "zo-o-neil")]
    [InlineData("!!!", "coach")]
    public void Ids_are_made_of_letters_and_digits_like_the_web_apps(string name, string id) =>
        Assert.Equal(id, LeaguePeople.IdFor(name));

    [Fact]
    public void Each_person_is_known_by_their_latest_season()
    {
        var earlier = Build() with { Year = 2028, Coaches = [new Coach("alex", "alex", "Alex", 1, 0, false), new Coach("robin", "robin", "Robin", 2, 0, false)] };

        var people = LeaguePeople.Of([earlier.Head, Next().Head]);

        Assert.Equal(new LeaguePerson("alex", "Sam", "alex", 2031), people.Single(p => p.PersonId == "alex"));
        Assert.Equal(new LeaguePerson("robin", "Robin", "robin", 2028), people.Single(p => p.PersonId == "robin"));
    }

    [Fact]
    public void A_new_coach_never_takes_an_id_someone_has_had()
    {
        // "Alex" is free as a name (Alex is Sam now) but not as an id.
        var added = new AddCoach("Alex") { People = People }.Apply(Next()).Season;

        var coach = added.Coaches[^1];
        Assert.Equal(("alex-2", "alex-2", "Alex"), (coach.Id, coach.PersonId, coach.Name));
        Assert.Equal(added.Coaches.Count, added.Coaches.DistinctBy(c => c.Id).Count());
        Assert.Empty(added.Lists["alex-2"]);
        Assert.Same(Next().Lists["alex"], added.Lists["alex"]);
    }

    [Fact]
    public void A_new_coach_cannot_take_a_former_coachs_name()
    {
        var refused = Assert.Throws<CommandException>(() => new AddCoach("robin") { People = People }.Apply(Next()));

        Assert.Equal("Robin has coached before (2028): add them as a former coach, or use another name.", refused.Message);
    }

    [Fact]
    public void A_former_coach_rejoins_as_the_same_person()
    {
        var result = new AddCoach(PersonId: "robin") { People = People }.Apply(Next());

        var robin = result.Season.Coaches[^1];
        Assert.Equal(("robin", "robin", "Robin", 5), (robin.Id, robin.PersonId, robin.Name, robin.DraftPosition));
        Assert.Equal("Robin rejoins 2031", result.Detail);
        Assert.Equal("Robin is already in 2031.", Assert.Throws<CommandException>(() => new AddCoach(PersonId: "robin") { People = People }.Apply(result.Season)).Message);
        Assert.Equal("No such former coach.", Assert.Throws<CommandException>(() => new AddCoach(PersonId: "nobody") { People = People }.Apply(Next())).Message);
    }

    [Fact]
    public void A_former_coach_whose_old_id_is_taken_gets_a_free_one()
    {
        var people = People.Append(new LeaguePerson("old-billie", "Bill", "billie", 2027)).ToList();

        var bill = new AddCoach(PersonId: "old-billie") { People = people }.Apply(Next()).Season.Coaches[^1];

        Assert.Equal(("bill", "old-billie"), (bill.Id, bill.PersonId));
    }

    [Fact]
    public void A_new_season_brings_back_former_coaches_and_gives_new_ones_free_ids()
    {
        var command = new CreateSeason(2031, ["alex", "billie"], ["Alex", "Jordan"], CopyRules: true, CopyPlayers: false) { FormerPersonIds = ["robin"], People = People };

        var season = command.Apply(Build() with { Coaches = [.. Build().Coaches.Select(c => c.Id == "alex" ? c with { Name = "Sam" } : c)] }).Season;

        Assert.Equal(["alex", "billie", "robin", "alex-2", "jordan"], season.Coaches.Select(c => c.Id));
        Assert.Equal("robin", season.Coaches[2].PersonId);
        Assert.Equal([1, 2, 3, 4, 5], season.Coaches.Select(c => c.DraftPosition));
        Assert.Throws<CommandException>(() => (command with { NewCoachNames = ["Robin"], FormerPersonIds = [] }).Apply(Build()));
        Assert.Throws<CommandException>(() => (command with { NewCoachNames = ["Jordan", "jordan"] }).Apply(Build()));
    }
}
