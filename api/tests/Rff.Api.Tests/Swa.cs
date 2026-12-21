using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Rff.Api.Tests;

/// <summary>Requests as Static Web Apps sends them to the API, and the API's JSON answers.</summary>
internal static class Swa
{
    /// <summary>A request signed in as <paramref name="email"/> (null: nobody), with an optional body.</summary>
    public static HttpRequest Request(string? email, string? body = null, string? name = null, string[]? roles = null)
    {
        var context = new DefaultHttpContext();
        if (email is not null)
        {
            var principal = JsonSerializer.Serialize(new
            {
                identityProvider = "aad",
                userId = "123",
                userDetails = email,
                userRoles = roles ?? ["anonymous", "authenticated"],
                claims = name is null ? Array.Empty<object>() : [new { typ = "name", val = name }],
            });
            context.Request.Headers[StaticWebAppsSignIn.Header] = Convert.ToBase64String(Encoding.UTF8.GetBytes(principal));
        }

        context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(body ?? ""));
        return context.Request;
    }

    public static (int Status, JsonElement Body) Read(IActionResult result)
    {
        var content = Assert.IsType<ContentResult>(result);
        return (content.StatusCode ?? 200, JsonDocument.Parse(content.Content!).RootElement);
    }
}
