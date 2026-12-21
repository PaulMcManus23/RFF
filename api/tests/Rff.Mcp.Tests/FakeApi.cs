using System.Net;
using System.Text;
using Rff.Domain.Serialization;

namespace Rff.Mcp.Tests;

/// <summary>Stands in for the RFF API: answers with a season and records what was sent.</summary>
internal sealed class FakeApi(Season season) : HttpMessageHandler
{
    public List<(HttpMethod Method, string Path, string Body, string? Token)> Calls { get; } = [];

    public Func<string, string>? Preview { get; init; }

    /// <summary>When set, every call fails with this status and error.</summary>
    public (HttpStatusCode Status, string Error)? Fail { get; init; }

    public RffApi Client() => new(new HttpClient(this) { BaseAddress = new Uri("https://rff.example/") });

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
        var token = request.Headers.TryGetValues(RffApi.TokenHeader, out var values) ? values.Single() : null;
        var path = request.RequestUri!.AbsolutePath;
        Calls.Add((request.Method, path, body, token));
        if (Fail is { } fail)
        {
            return new HttpResponseMessage(fail.Status) { Content = new StringContent($$"""{"error":"{{fail.Error}}"}""", Encoding.UTF8, "application/json") };
        }

        var answer = path switch
        {
            _ when path.EndsWith("/preview", StringComparison.Ordinal) => Preview?.Invoke(body) ?? "{}",
            _ when request.Method == HttpMethod.Get || request.Method == HttpMethod.Put => SeasonJson.Write(season with
            {
                Audit = [new AuditEntry(DateTimeOffset.UnixEpoch, "Claude", AuditAction.Score, "Round 3: 2 scores updated"), .. season.Audit],
            }),
            _ => "{}",
        };
        return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(answer, Encoding.UTF8, "application/json") };
    }
}
