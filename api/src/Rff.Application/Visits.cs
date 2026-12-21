namespace Rff.Application;

/// <summary>Someone who has opened the app: when last, and how many times.</summary>
/// <param name="Linked">Whether the sign-in belongs to a coach, in any season.</param>
public sealed record Visitor(string Email, DateTimeOffset LastSeen, int Visits, bool Linked);

/// <summary>Who opens the app, by sign-in email, so admins can see which coaches have got in.</summary>
public interface IVisitLog
{
    /// <summary>Best effort: never throws, since nobody should be kept out because a visit wasn't noted.</summary>
    Task RecordAsync(string email, bool linked, DateTimeOffset at, CancellationToken cancellationToken);

    Task<IReadOnlyList<Visitor>> ListAsync(CancellationToken cancellationToken);
}

public static class VisitRules
{
    /// <summary>Opening the app again within this long is the same visit.</summary>
    public static readonly TimeSpan SameVisit = TimeSpan.FromMinutes(30);

    /// <summary>How long to keep a sign-in that isn't linked to a coach.</summary>
    public static readonly TimeSpan KeepUnlinked = TimeSpan.FromDays(30);

    /// <summary>Anyone with a Microsoft account can sign in, so only so many strangers are kept.</summary>
    public const int MaxUnlinked = 100;
}

/// <summary>Keeps visits in memory: for tests, and for running the API without a database.</summary>
public sealed class InMemoryVisitLog : IVisitLog
{
    private readonly Lock gate = new();
    private readonly Dictionary<string, Visitor> visitors = new(StringComparer.OrdinalIgnoreCase);

    public Task RecordAsync(string email, bool linked, DateTimeOffset at, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(email);
        lock (gate)
        {
            var before = visitors.GetValueOrDefault(email.Trim());
            var visits = before is null ? 1 : before.Visits + (at - before.LastSeen >= VisitRules.SameVisit ? 1 : 0);
            visitors[email.Trim()] = new Visitor(email.Trim(), at, visits, linked);
        }

        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<Visitor>> ListAsync(CancellationToken cancellationToken)
    {
        lock (gate)
        {
            return Task.FromResult<IReadOnlyList<Visitor>>([.. visitors.Values]);
        }
    }
}
