using System.Globalization;
using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>RFC 6901 JSON Pointer helpers used by the engine's data store.</summary>
public static class Pointer
{
    public static string EscapeToken(string token)
    {
        return token.Replace("~", "~0").Replace("/", "~1");
    }

    public static string UnescapeToken(string token)
    {
        return token.Replace("~1", "/").Replace("~0", "~");
    }

    /// <summary>"" and "/" both denote the whole document.</summary>
    public static List<string> ParsePointer(string pointer)
    {
        if (pointer == "" || pointer == "/")
        {
            return new List<string>();
        }
        var withoutSlash = pointer.StartsWith('/') ? pointer[1..] : pointer;
        return withoutSlash.Split('/').Select(UnescapeToken).ToList();
    }

    /// <summary>
    /// Reads the value at a pointer. The found flag distinguishes "location
    /// missing" (TypeScript undefined) from "location is JSON null".
    /// </summary>
    public static bool TryGetPointer(JsonNode? data, string pointer, out JsonNode? value)
    {
        var current = data;
        foreach (var token in ParsePointer(pointer))
        {
            switch (current)
            {
                case null:
                    value = null;
                    return false;
                case JsonObject o:
                    if (!o.ContainsKey(token))
                    {
                        value = null;
                        return false;
                    }
                    current = o[token];
                    break;
                case JsonArray a:
                    if (!TryIndex(token, a.Count, out var index))
                    {
                        value = null;
                        return false;
                    }
                    current = a[index];
                    break;
                default:
                    value = null;
                    return false;
            }
        }
        value = current;
        return true;
    }

    public static JsonNode? GetPointer(JsonNode? data, string pointer)
    {
        return TryGetPointer(data, pointer, out var value) ? value : null;
    }

    /// <summary>
    /// Sets the value at a pointer, creating missing containers on the way:
    /// an index token yields an array, anything else an object. Existing
    /// containers keep their kind. The document is mutated in place (the C#
    /// engine replaces structural sharing with per-node version counters).
    /// </summary>
    public static JsonNode? SetPointer(JsonNode? data, string pointer, JsonNode? value)
    {
        var tokens = ParsePointer(pointer);
        return SetTokens(data, tokens, 0, value);
    }

    /// <summary>
    /// Removes the value at a pointer: the location becomes absent. This is the
    /// port of the TypeScript core storing <c>undefined</c> (JS distinguishes
    /// undefined from null; JsonNode cannot), which adapters use when a field
    /// is cleared. Missing locations are no-ops; the document is mutated in
    /// place. Unsetting the root ("") yields a null document.
    /// </summary>
    public static JsonNode? RemovePointer(JsonNode? data, string pointer)
    {
        var tokens = ParsePointer(pointer);
        if (tokens.Count == 0)
        {
            return null;
        }
        var current = data;
        for (var i = 0; i < tokens.Count - 1; i++)
        {
            var token = tokens[i];
            current = current switch
            {
                JsonObject o when o.ContainsKey(token) => o[token],
                JsonArray a when TryIndex(token, a.Count, out var index) => a[index],
                _ => null,
            };
            if (current is null or not (JsonObject or JsonArray))
            {
                return data;
            }
        }

        var last = tokens[^1];
        switch (current)
        {
            case JsonObject o:
                o.Remove(last);
                break;
            case JsonArray a when TryIndex(last, a.Count, out var lastIndex):
                a.RemoveAt(lastIndex);
                break;
        }
        return data;
    }

    private static JsonNode? SetTokens(JsonNode? node, List<string> tokens, int index, JsonNode? value)
    {
        if (index == tokens.Count)
        {
            return value;
        }
        var token = tokens[index];
        var container = EnsureContainer(node, token);
        if (index == tokens.Count - 1)
        {
            SetChild(container, token, value);
            return container;
        }
        var child = GetChild(container, token);
        var newChild = SetTokens(child, tokens, index + 1, value);
        SetChild(container, token, newChild);
        return container;
    }

    private static JsonNode EnsureContainer(JsonNode? node, string token)
    {
        if (node is JsonObject or JsonArray)
        {
            return node;
        }
        return IsIndexToken(token) ? new JsonArray() : new JsonObject();
    }

    internal static bool IsIndexToken(string token)
    {
        if (token.Length == 0 || token.Length > 1 && token[0] == '0')
        {
            return false;
        }
        foreach (var c in token)
        {
            if (c < '0' || c > '9')
            {
                return false;
            }
        }
        return token.Length > 0;
    }

    private static bool TryIndex(string token, int count, out int index)
    {
        index = -1;
        if (!IsIndexToken(token))
        {
            return false;
        }
        var candidate = int.Parse(token, CultureInfo.InvariantCulture);
        if (candidate < 0 || candidate >= count)
        {
            return false;
        }
        index = candidate;
        return true;
    }

    private static JsonNode? GetChild(JsonNode container, string token)
    {
        switch (container)
        {
            case JsonObject o:
                return o.ContainsKey(token) ? o[token] : null;
            case JsonArray a:
                return TryIndex(token, a.Count, out var index) ? a[index] : null;
            default:
                throw new InvalidOperationException("Container must be an object or an array.");
        }
    }

    private static void SetChild(JsonNode container, string token, JsonNode? value)
    {
        switch (container)
        {
            case JsonObject o:
                o[token] = value;
                break;
            case JsonArray a:
                if (!IsIndexToken(token))
                {
                    throw new InvalidOperationException(
                        $"Cannot use non-index token '{token}' on an array.");
                }
                var index = int.Parse(token, CultureInfo.InvariantCulture);
                // JavaScript grows sparse arrays; JsonNode fills with JSON null,
                // which no fixture exercises.
                while (a.Count <= index)
                {
                    a.Add(null);
                }
                a[index] = value;
                break;
            default:
                throw new InvalidOperationException("Container must be an object or an array.");
        }
    }
}
