using System.Security.Cryptography;
using System.Text;

namespace Rff.Application;

/// <summary>
/// API tokens for assistants. A token is 256 random bits; the API keeps only its SHA-256 hash, so
/// the settings never hold a usable token.
/// </summary>
public static class AgentTokens
{
    private const string Prefix = "rff_";

    /// <summary>Makes a new token and the hash to configure for it.</summary>
    public static (string Token, string Hash) Create()
    {
        var token = Prefix + Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        return (token, Convert.ToHexStringLower(Hash(token)));
    }

    /// <summary>Whether <paramref name="token"/> hashes to one of <paramref name="hashes"/> (hex). Takes the same time either way.</summary>
    public static bool IsValid(string? token, IEnumerable<string> hashes)
    {
        ArgumentNullException.ThrowIfNull(hashes);
        if (token is null || !token.StartsWith(Prefix, StringComparison.Ordinal) || token.Length < 40)
        {
            return false;
        }

        var hash = Hash(token);
        var valid = false;
        foreach (var configured in hashes)
        {
            valid |= TryHex(configured, out var bytes) && CryptographicOperations.FixedTimeEquals(bytes, hash);
        }

        return valid;
    }

    private static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

    private static bool TryHex(string hex, out byte[] bytes)
    {
        try
        {
            bytes = Convert.FromHexString(hex.Trim());
            return true;
        }
        catch (FormatException)
        {
            bytes = [];
            return false;
        }
    }
}
