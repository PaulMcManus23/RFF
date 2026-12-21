using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Rff.Domain.Commands;
using Rff.Domain.Tests;

namespace Rff.Application.Tests;

public class AgentTokensTests
{
    [Fact]
    public void A_token_is_valid_only_against_its_own_hash()
    {
        var (token, hash) = AgentTokens.Create();
        var (other, otherHash) = AgentTokens.Create();

        Assert.NotEqual(token, other);
        Assert.StartsWith("rff_", token, StringComparison.Ordinal);
        Assert.Equal(64, hash.Length);
        Assert.True(AgentTokens.IsValid(token, [otherHash, hash]));
        Assert.True(AgentTokens.IsValid(token, [hash.ToUpperInvariant()]));
        Assert.False(AgentTokens.IsValid(token, [otherHash]));
        Assert.False(AgentTokens.IsValid(token, []));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("rff_short")]
    public void Missing_or_malformed_tokens_are_refused(string? token)
    {
        var (_, hash) = AgentTokens.Create();
        Assert.False(AgentTokens.IsValid(token, [hash, "not hex"]));
    }

    [Fact]
    public async Task An_agent_acts_as_admin_under_its_own_name_and_never_sees_sign_ins()
    {
        var season = TestSeason.Build();
        season = season with { Coaches = [season.Coaches[0] with { Email = "alex@example.com" }, .. season.Coaches.Skip(1)] };
        var service = new LeagueService(new InMemorySeasonStore([season]), new FakeTimeProvider(), Options.Create(new LeagueOptions()));
        var claude = new LeagueUser("agent", "Claude", IsAgent: true);
        var ct = TestContext.Current.CancellationToken;

        var read = await service.GetSeasonAsync(2030, claude, ct);
        var locked = await service.RunAsync(2030, claude, new SetRoundLock(3, true), ct);

        Assert.All(read.Coaches, c => Assert.Null(c.Email));
        Assert.Contains(3, locked.LockedRounds);
        Assert.Equal("Claude", locked.Audit[0].By);
        Assert.All(locked.Coaches, c => Assert.Null(c.Email));
    }
}
