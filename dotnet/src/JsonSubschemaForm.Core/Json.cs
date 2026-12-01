using System.Globalization;
using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>
/// JsonNode helpers shared by the engine. Mirrors the TypeScript core's
/// loose-value semantics: JSON null is represented as a null reference, so
/// "property absent" and "property is JSON null" are distinguished by the
/// found flag of <see cref="Pointer.TryGetPointer"/>, never by null checks.
/// </summary>
public static class Json
{
    public static bool TryGetString(JsonNode? node, out string value)
    {
        if (node is JsonValue v && v.TryGetValue<string>(out var s))
        {
            value = s;
            return true;
        }
        value = "";
        return false;
    }

    /// <summary>Extracts a double from any numeric JsonValue (long, double, decimal-backed).</summary>
    public static bool TryGetNumber(JsonNode? node, out double value)
    {
        if (node is JsonValue v)
        {
            if (v.TryGetValue<double>(out var d))
            {
                value = d;
                return true;
            }
            if (v.TryGetValue<long>(out var l))
            {
                value = l;
                return true;
            }
            if (v.TryGetValue<decimal>(out var m))
            {
                value = (double)m;
                return true;
            }
        }
        value = 0;
        return false;
    }

    public static bool TryGetBoolean(JsonNode? node, out bool value)
    {
        if (node is JsonValue v && v.TryGetValue<bool>(out var b))
        {
            value = b;
            return true;
        }
        value = false;
        return false;
    }

    public static bool IsTrue(JsonNode? node) => node is JsonValue v && v.TryGetValue<bool>(out var b) && b;

    public static bool IsFalse(JsonNode? node) => node is JsonValue v && v.TryGetValue<bool>(out var b) && !b;

    public static bool IsString(JsonNode? node) => node is JsonValue v && v.TryGetValue<string>(out _);

    public static bool IsNumber(JsonNode? node) => TryGetNumber(node, out _);

    /// <summary>
    /// Deep JSON equality matching the TypeScript deepEqual: order-insensitive
    /// for objects, order-sensitive for arrays, numeric by value (42 == 42.0),
    /// and JSON null equals JSON null. Kind mismatches (number vs string, etc.)
    /// are never equal, mirroring the typeof guard.
    /// </summary>
    public static bool DeepEquals(JsonNode? a, JsonNode? b)
    {
        if (a is null || b is null)
        {
            return a is null && b is null;
        }
        if (a is JsonObject ao)
        {
            if (b is not JsonObject bo) return false;
            if (ao.Count != bo.Count) return false;
            foreach (var (key, value) in ao)
            {
                if (!bo.ContainsKey(key)) return false;
                if (!DeepEquals(value, bo[key])) return false;
            }
            return true;
        }
        if (a is JsonArray aa)
        {
            if (b is not JsonArray ba) return false;
            if (aa.Count != ba.Count) return false;
            for (var i = 0; i < aa.Count; i++)
            {
                if (!DeepEquals(aa[i], ba[i])) return false;
            }
            return true;
        }
        if (a is JsonValue va && b is JsonValue vb)
        {
            if (TryGetNumber(va, out var na) && TryGetNumber(vb, out var nb))
            {
                return na.Equals(nb);
            }
            if (TryGetBoolean(va, out var xa) && TryGetBoolean(vb, out var xb))
            {
                return xa == xb;
            }
            if (TryGetString(va, out var sa) && TryGetString(vb, out var sb))
            {
                return sa == sb;
            }
            return false;
        }
        return false;
    }

    /// <summary>String length in Unicode code points, matching [...value].length.</summary>
    public static int CodePointLength(string value)
    {
        var length = 0;
        foreach (var rune in value.EnumerateRunes())
        {
            _ = rune;
            length++;
        }
        return length;
    }

    public static int IndexTokenValue(string token)
    {
        return int.Parse(token, CultureInfo.InvariantCulture);
    }
}
