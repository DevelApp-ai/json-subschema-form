using System.Runtime.CompilerServices;
using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>Thrown when a $ref cannot be inlined at split time.</summary>
public sealed class RefResolutionError(string message) : Exception(message);

/// <summary>
/// Inlines $refs at split time so every emitted subschema is self-contained.
/// Only same-document pointers ("#/...") are supported. Recursive
/// (self-referential) refs throw: inlining them would not terminate, and
/// structural support is a documented M2 design task.
/// </summary>
public sealed class RefResolver
{
    private readonly JsonObject _root;
    private readonly Dictionary<string, JsonObject> _refCache = new();
    private readonly ConditionalWeakTable<JsonObject, JsonObject> _schemaCache = new();

    public RefResolver(JsonObject root)
    {
        _root = root;
    }

    /// <summary>Returns a deep, self-contained copy of schema with every $ref inlined.</summary>
    public JsonObject Resolve(JsonObject schema)
    {
        if (_schemaCache.TryGetValue(schema, out var cached))
        {
            return cached;
        }
        var resolved = (JsonObject)ResolveSchema(schema, new List<string>());
        _schemaCache.AddOrUpdate(schema, resolved);
        return resolved;
    }

    private JsonNode ResolveSchema(JsonObject schema, List<string> stack)
    {
        string? reference = null;
        if (schema.TryGetPropertyValue("$ref", out var refNode) && Json.TryGetString(refNode, out var refText))
        {
            reference = refText;
        }
        if (reference is not null && !reference.StartsWith('#'))
        {
            throw new RefResolutionError($"External $ref \"{reference}\" is not supported at split time");
        }
        var merged = reference is null ? schema : MergeRefTarget(reference, schema, stack);
        var nextStack = reference is null ? stack : new List<string>(stack) { reference };
        return DeepResolve(merged, nextStack);
    }

    /// <summary>2020-12 semantics: siblings of $ref are merged over the resolved target.</summary>
    private JsonObject MergeRefTarget(string reference, JsonObject schema, List<string> stack)
    {
        if (stack.Contains(reference))
        {
            throw new RefResolutionError($"Recursive $ref \"{reference}\" is not supported at split time");
        }
        if (!_refCache.TryGetValue(reference, out var target))
        {
            target = (JsonObject)ResolvePointer(reference);
            _refCache[reference] = target;
        }
        var merged = new JsonObject();
        if (target is JsonObject targetObject)
        {
            foreach (var (key, value) in targetObject)
            {
                merged[key] = value?.DeepClone();
            }
        }
        foreach (var (key, value) in schema)
        {
            if (key != "$ref")
            {
                merged[key] = value?.DeepClone();
            }
        }
        return merged;
    }

    private JsonNode ResolvePointer(string reference)
    {
        var tokens = reference.Split('/').Skip(1).Select(Pointer.UnescapeToken).ToList();
        JsonNode? current = _root;
        for (var i = 0; i < tokens.Count; i++)
        {
            if (current is not (JsonObject or JsonArray))
            {
                throw new RefResolutionError($"Cannot resolve $ref \"{reference}\": path leaves the document");
            }
            if (!TryStep(current, tokens[i], out var next))
            {
                throw new RefResolutionError($"Cannot resolve $ref \"{reference}\": path leaves the document");
            }
            current = next;
        }
        if (current is null)
        {
            throw new RefResolutionError($"Cannot resolve $ref \"{reference}\": target not found");
        }
        if (current is not JsonObject target)
        {
            // {...target} of a non-object spreads to nothing in the TS core;
            // the C# port treats it as an empty object.
            return new JsonObject();
        }
        return target;
    }

    private static bool TryStep(JsonNode container, string token, out JsonNode? next)
    {
        switch (container)
        {
            case JsonObject o:
                if (!o.ContainsKey(token))
                {
                    next = null;
                    return false;
                }
                next = o[token];
                return true;
            case JsonArray a:
                if (!Pointer.IsIndexToken(token) || int.Parse(token) >= a.Count)
                {
                    next = null;
                    return false;
                }
                next = a[int.Parse(token)];
                return true;
            default:
                next = null;
                return false;
        }
    }

    /// <summary>
    /// Deep-copies the merged schema, intercepting nested $refs. Every clone is
    /// fresh: JsonNode values cannot be shared across documents, so unlike the
    /// structurally-sharing TS core, resolved primitives are copied too.
    /// </summary>
    private JsonNode DeepResolve(JsonNode? node, List<string> stack)
    {
        switch (node)
        {
            case JsonArray array:
                var resolvedArray = new JsonArray();
                foreach (var item in array)
                {
                    resolvedArray.Add(DeepResolve(item, stack));
                }
                return resolvedArray;
            case JsonObject obj:
                if (Json.TryGetString(obj["$ref"], out _))
                {
                    return ResolveSchema(obj, stack);
                }
                var resolved = new JsonObject();
                foreach (var (key, value) in obj)
                {
                    resolved[key] = DeepResolve(value, stack);
                }
                return resolved;
            default:
                return node?.DeepClone()!;
        }
    }
}
