using System.Text.Json;
using Rff.Domain.Serialization;

namespace Rff.Domain.Tests;

internal static class SameSeason
{
    /// <summary>Same season, compared as JSON by value: 14.0 and 14 are the same amount.</summary>
    public static void Equal(Season expected, Season actual)
    {
        var want = SeasonJson.Write(expected);
        var got = SeasonJson.Write(actual);
        if (!JsonElement.DeepEquals(JsonDocument.Parse(want).RootElement, JsonDocument.Parse(got).RootElement))
        {
            Assert.Equal(want, got);
        }
    }
}
