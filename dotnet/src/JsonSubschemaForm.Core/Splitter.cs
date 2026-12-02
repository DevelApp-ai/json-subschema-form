using System.Runtime.CompilerServices;
using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>
/// Splits a JSON Schema into a tree of self-contained subschema nodes.
/// Structural rules (see ARCHITECTURE.md, "Splitter rules"):
/// - properties and prefixItems produce child nodes (positional items use /0, /1, ...).
/// - arrays get an item template node at pointer "/-".
/// - anyOf/oneOf become option nodes; if/then/else stays on the schema for validation.
/// - patternProperties/additionalProperties stay on the schema; they are data-dependent.
/// - required is lifted onto each child node as a boolean flag.
/// - node ids are the node's pointer (plus "#i" for option branches), so
///   component identity survives re-splits as long as data locations persist.
/// - UISchema rules (render-only) refine UINodes, labels, and child order.
/// Output is memoized per (schema, uiSchema) identity pair.
/// </summary>
public static class Splitter
{
    private static readonly ConditionalWeakTable<JsonObject, UiSchemaCache> Cache = new();

    private sealed class UiSchemaCache
    {
        public List<KeyValuePair<JsonObject?, SubschemaNode>> Entries { get; } = new();
    }

    public static SubschemaNode SplitRoot(JsonObject schema, JsonObject? uiSchema = null)
    {
        var cache = Cache.GetOrCreateValue(schema);
        foreach (var entry in cache.Entries)
        {
            if (ReferenceEquals(entry.Key, uiSchema))
            {
                return entry.Value;
            }
        }
        var resolver = new RefResolver(schema);
        var tree = SplitNode(schema, "", null, false, resolver);
        UiSchema.Apply(tree, uiSchema);
        cache.Entries.Add(new KeyValuePair<JsonObject?, SubschemaNode>(uiSchema, tree));
        return tree;
    }

    internal static SubschemaNode SplitNode(
        JsonObject rawSchema,
        string pointer,
        string? inheritedLabel,
        bool requiredInParent,
        RefResolver resolver,
        int? optionIndex = null)
    {
        var schema = resolver.Resolve(rawSchema);
        var label = schema.TryGetPropertyValue("title", out var title) && Json.TryGetString(title, out var titleText)
            ? titleText
            : inheritedLabel;
        var id = optionIndex is null ? pointer : $"{pointer}#{optionIndex}";

        var branches = Branches(schema);
        if (branches is not null)
        {
            var optionNodes = branches
                .Select((branch, index) => SplitNode(AsObject(branch), pointer, label, false, resolver, index))
                .ToList();
            return new SubschemaNode
            {
                Id = id,
                Pointer = pointer,
                Kind = "options",
                Label = label,
                Required = requiredInParent,
                Schema = schema,
                Options = optionNodes,
                Ui = new UiNode
                {
                    Kind = "options",
                    Label = label,
                    Options = optionNodes.Select(option => option.Ui).ToList(),
                },
            };
        }

        var kind = KindOf(schema);

        if (kind == "object")
        {
            var children = new List<SubschemaNode>();
            var requiredNames = RequiredNames(schema);
            if (schema.TryGetPropertyValue("properties", out var propertiesNode) && propertiesNode is JsonObject properties)
            {
                foreach (var (name, propertySchema) in properties)
                {
                    children.Add(SplitNode(
                        AsObject(propertySchema),
                        $"{pointer}/{Pointer.EscapeToken(name)}",
                        name,
                        requiredNames.Contains(name),
                        resolver));
                }
            }
            return new SubschemaNode
            {
                Id = id,
                Pointer = pointer,
                Kind = kind,
                Label = label,
                Required = requiredInParent,
                Schema = schema,
                Ui = new UiNode { Kind = "group", Label = label, Children = children.Select(child => child.Ui).ToList() },
                Options = null,
                ItemNode = null,
            }.WithChildren(children);
        }

        if (kind == "array")
        {
            // draft-07 tuple form (items as array) is treated as prefixItems.
            var prefix = schema.TryGetPropertyValue("prefixItems", out var prefixNode) && prefixNode is JsonArray prefixArray
                ? prefixArray
                : schema.TryGetPropertyValue("items", out var itemsNode) && itemsNode is JsonArray itemsArray
                    ? itemsArray
                    : new JsonArray();
            var children = new List<SubschemaNode>();
            for (var index = 0; index < prefix.Count; index++)
            {
                children.Add(SplitNode(
                    AsObject(prefix[index]),
                    $"{pointer}/{index}",
                    $"item {index + 1}",
                    false,
                    resolver));
            }
            var itemNode = schema.TryGetPropertyValue("items", out var itemsForTemplate) && itemsForTemplate is JsonObject itemsSchema
                ? SplitNode(itemsSchema, $"{pointer}/-", label, false, resolver)
                : null;
            return new SubschemaNode
            {
                Id = id,
                Pointer = pointer,
                Kind = kind,
                Label = label,
                Required = requiredInParent,
                Schema = schema,
                ItemNode = itemNode,
                Ui = new UiNode { Kind = "group", Label = label, Children = children.Select(child => child.Ui).ToList() },
                Options = null,
            }.WithChildren(children);
        }

        return new SubschemaNode
        {
            Id = id,
            Pointer = pointer,
            Kind = kind,
            Label = label,
            Required = requiredInParent,
            Schema = schema,
            Options = null,
            ItemNode = null,
            Ui = new UiNode { Kind = "field", Label = label ?? pointer, Widget = DefaultWidget(schema, kind) },
        };
    }

    private static SubschemaNode WithChildren(this SubschemaNode node, List<SubschemaNode> children)
    {
        node.Children.AddRange(children);
        return node;
    }

    private static JsonArray? Branches(JsonObject schema)
    {
        if (schema.TryGetPropertyValue("anyOf", out var anyOf) && anyOf is JsonArray anyOfArray)
        {
            return anyOfArray;
        }
        if (schema.TryGetPropertyValue("oneOf", out var oneOf) && oneOf is JsonArray oneOfArray)
        {
            return oneOfArray;
        }
        return null;
    }

    private static HashSet<string> RequiredNames(JsonObject schema)
    {
        var names = new HashSet<string>(StringComparer.Ordinal);
        if (schema.TryGetPropertyValue("required", out var required) && required is JsonArray array)
        {
            foreach (var item in array)
            {
                if (Json.TryGetString(item, out var name))
                {
                    names.Add(name);
                }
            }
        }
        return names;
    }

    private static string KindOf(JsonObject schema)
    {
        if (schema.TryGetPropertyValue("type", out var typeNode))
        {
            if (Json.TryGetString(typeNode, out var typeText))
            {
                return typeText;
            }
            if (typeNode is JsonArray types)
            {
                if (types.Any(t => Json.TryGetString(t, out var s) && s == "object"))
                {
                    return "object";
                }
                if (types.Any(t => Json.TryGetString(t, out var s) && s == "array"))
                {
                    return "array";
                }
                var first = types.Count > 0 ? types[0] : null;
                return first is not null && Json.TryGetString(first, out var firstText) ? firstText : "any";
            }
        }
        if (schema.ContainsKey("properties"))
        {
            return "object";
        }
        if (schema.ContainsKey("items") || schema.ContainsKey("prefixItems"))
        {
            return "array";
        }
        return "any";
    }

    private static string DefaultWidget(JsonObject schema, string kind)
    {
        if (schema.TryGetPropertyValue("enum", out var enumNode) && enumNode is JsonArray)
        {
            return "select";
        }
        if (kind == "string")
        {
            return StringWidget(schema);
        }
        return kind switch
        {
            "boolean" => "checkbox",
            "integer" => "number",
            "number" => "number",
            _ => "text",
        };
    }

    /// <summary>
    /// Format-driven string widgets (M13), port of the TS stringWidget: the
    /// standard formats date, date-time, time, email, and uri map to typed
    /// inputs; password and textarea are library conventions. Unknown or
    /// absent formats stay text.
    /// </summary>
    private static string StringWidget(JsonObject schema)
    {
        var format = schema.TryGetPropertyValue("format", out var formatNode) && formatNode is JsonValue v && v.TryGetValue<string>(out var text)
            ? text
            : "";
        return format switch
        {
            "date" => "date",
            "date-time" => "datetime",
            "time" => "time",
            "email" => "email",
            "uri" => "url",
            "password" => "password",
            "textarea" => "textarea",
            _ => "text",
        };
    }

    private static JsonObject AsObject(JsonNode? node)
    {
        if (node is JsonObject obj)
        {
            return obj;
        }
        // The TS core assumes object schemas everywhere; malformed entries
        // (enum booleans aside) are not part of the fixture spec, so the port
        // fails fast with a clear error instead of spreading undefined.
        throw new InvalidOperationException("A subschema entry must be a JSON object.");
    }
}
