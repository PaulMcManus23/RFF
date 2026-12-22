using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Rff.Api;

/// <summary>
/// Reads a time from a request body only when it says its time zone ("Z" or "+11:00"). Without one, the
/// server would read it in its own zone and the web app in the browser's.
/// </summary>
public sealed class OffsetTimeConverter : JsonConverter<DateTimeOffset>
{
    public override DateTimeOffset Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.GetString() ?? throw new JsonException("A time can't be empty.");
        var time = text.Contains('T', StringComparison.Ordinal) ? text[text.IndexOf('T', StringComparison.Ordinal)..] : "";
        var hasOffset = time.EndsWith('Z') || time.EndsWith('z') || time.LastIndexOfAny(['+', '-']) > 0;
        if (!hasOffset || !DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var value))
        {
            throw new JsonException($"\"{text}\" needs a date, a time and a time zone, like 2030-03-14T19:40:00+11:00.");
        }

        return value;
    }

    public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options)
    {
        ArgumentNullException.ThrowIfNull(writer);
        writer.WriteStringValue(value);
    }
}
