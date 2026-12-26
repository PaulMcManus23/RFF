using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Rff.Domain.Commands;
using Rff.Domain.Serialization;

namespace Rff.Api;

/// <summary>JSON in and out in the web app's spelling, and rule errors as HTTP statuses.</summary>
public static class ApiResults
{
    public static IActionResult Json(object value, int status = StatusCodes.Status200OK) => new ContentResult
    {
        Content = JsonSerializer.Serialize(value, value.GetType(), SeasonJson.Options),
        ContentType = "application/json; charset=utf-8",
        StatusCode = status,
    };

    /// <summary>
    /// Request bodies are read strictly: a field the command needs must be there and, unless it may be
    /// null, not null, and a time must say its time zone. Otherwise a body like <c>{}</c> binds a command with null names and fails deep inside.
    /// </summary>
    private static readonly JsonSerializerOptions RequestOptions = new(SeasonJson.Options)
    {
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
        Converters = { new OffsetTimeConverter() },
    };

    public static IActionResult Problem(int status, string message) => Json(new ProblemBody(message), status);

    /// <summary>Reads the request body as <typeparamref name="T"/>.</summary>
    /// <exception cref="BadRequestException">The body is missing or isn't valid JSON for <typeparamref name="T"/>.</exception>
    public static async Task<T> BodyAsync<T>(HttpRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        try
        {
            return await JsonSerializer.DeserializeAsync<T>(request.Body, RequestOptions, cancellationToken)
                ?? throw new BadRequestException("The request has no body.");
        }
        catch (JsonException e)
        {
            throw new BadRequestException($"The request body isn't valid: {e.Message}");
        }
    }

    /// <summary>Runs <paramref name="work"/> and turns the league's exceptions into statuses.</summary>
    public static async Task<IActionResult> HandleAsync(Func<Task<IActionResult>> work)
    {
        ArgumentNullException.ThrowIfNull(work);
        try
        {
            return await work();
        }
        catch (UnauthorizedException e)
        {
            return Problem(StatusCodes.Status401Unauthorized, e.Message);
        }
        catch (ForbiddenException e)
        {
            return Problem(StatusCodes.Status403Forbidden, e.Message);
        }
        catch (NotFoundException e)
        {
            return Problem(StatusCodes.Status404NotFound, e.Message);
        }
        catch (Exception e) when (e is ConflictException or ChangedException)
        {
            return Problem(StatusCodes.Status409Conflict, e.Message);
        }
        catch (UpstreamException e)
        {
            return Problem(StatusCodes.Status502BadGateway, e.Message);
        }
        catch (Exception e) when (e is CommandException or BadRequestException)
        {
            return Problem(StatusCodes.Status400BadRequest, e.Message);
        }
    }

    private sealed record ProblemBody(string Error);
}

public class BadRequestException(string message) : Exception(message);

public class UnauthorizedException(string message) : Exception(message);
