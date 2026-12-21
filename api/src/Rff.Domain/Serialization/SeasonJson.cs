using System.Text.Json;
using System.Text.Json.Serialization;

namespace Rff.Domain.Serialization;

/// <summary>JSON settings that read and write seasons exactly as the web app does.</summary>
public static class SeasonJson
{
    public static JsonSerializerOptions Options { get; } = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.KebabCaseLower, allowIntegerValues: false) },
    };

    public static Season Read(string json) =>
        JsonSerializer.Deserialize<Season>(json, Options) ?? throw new JsonException("The season document is empty.");

    public static string Write(Season season) => JsonSerializer.Serialize(season, Options);
}
