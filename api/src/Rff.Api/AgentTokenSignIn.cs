using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;

namespace Rff.Api;

/// <summary>
/// Signs in an assistant (Claude, through the RFF MCP server) by its API token in the
/// <c>x-rff-agent-token</c> header (see <see cref="AgentTokens"/>). This is the only sign-in the
/// <c>/api/agent/*</c> endpoints accept: they ignore Static Web Apps sign-ins.
/// </summary>
public sealed class AgentTokenSignIn(IOptions<LeagueOptions> options) : ISignIn
{
    public const string Header = "x-rff-agent-token";

    public LeagueUser? UserOf(HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        var token = request.Headers[Header].FirstOrDefault();
        return AgentTokens.IsValid(token, options.Value.AgentTokenHashes)
            ? new LeagueUser("agent", options.Value.AgentName, IsAgent: true)
            : null;
    }
}
