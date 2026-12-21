using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;

namespace Rff.Api;

/// <summary>Works out who is calling. Auth is pluggable: swap this for another sign-in provider.</summary>
public interface ISignIn
{
    /// <returns>The signed-in person, or null when nobody is signed in.</returns>
    LeagueUser? UserOf(HttpRequest request);
}

/// <summary>
/// Static Web Apps signs people in and passes them to the API in the <c>x-ms-client-principal</c>
/// header (base64 JSON). SWA sets the header itself, so a caller can't forge it. The sign-in
/// identity (<c>userDetails</c>) is an email for Microsoft and Google sign-ins and a username for
/// GitHub; admins link whichever it is to a coach.
/// </summary>
public sealed class StaticWebAppsSignIn : ISignIn
{
    public const string Header = "x-ms-client-principal";

    public LeagueUser? UserOf(HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.Headers[Header].FirstOrDefault() is not { Length: > 0 } encoded)
        {
            return null;
        }

        ClientPrincipal? principal;
        try
        {
            principal = JsonSerializer.Deserialize<ClientPrincipal>(Encoding.UTF8.GetString(Convert.FromBase64String(encoded)), JsonSerializerOptions.Web);
        }
        catch (Exception e) when (e is FormatException or JsonException)
        {
            return null;
        }

        if (principal is not { UserDetails.Length: > 0 } || principal.UserRoles?.Contains("authenticated") != true)
        {
            return null;
        }

        var name = principal.Claims?.FirstOrDefault(c => c.Typ is "name" or "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name")?.Val;
        return new LeagueUser(principal.UserDetails, string.IsNullOrWhiteSpace(name) ? principal.UserDetails : name);
    }

    private sealed record ClientPrincipal(string? IdentityProvider, string? UserId, string? UserDetails, IReadOnlyList<string>? UserRoles, IReadOnlyList<ClientClaim>? Claims);

    private sealed record ClientClaim(string Typ, string Val);
}
