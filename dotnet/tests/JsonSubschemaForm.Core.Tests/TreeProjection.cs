using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core.Tests;

/// <summary>
/// Readable projection of a subschema tree for conformance fixtures, mirroring
/// the TypeScript runner's treeProjection.ts: pins observable structure
/// (ids, pointers, kinds, required flags, widgets, UISchema extras, carried
/// keywords) without pinning internal representation.
/// </summary>
public static class TreeProjection
{
    private static readonly string[] Carries = { "allOf", "if", "then", "else", "patternProperties", "additionalProperties" };

    public static JsonObject Project(SubschemaNode node)
    {
        var projection = new JsonObject
        {
            ["id"] = node.Id,
            ["pointer"] = node.Pointer,
            ["kind"] = node.Kind,
            ["required"] = node.Required,
        };
        if (node.Label is not null)
        {
            projection["label"] = node.Label;
        }
        if (node.Ui.Hidden == true)
        {
            projection["hidden"] = true;
        }
        if (node.Ui.ClassNames is not null)
        {
            projection["classNames"] = node.Ui.ClassNames;
        }
        if (node.Ui.Kind == "field")
        {
            projection["widget"] = node.Ui.Widget;
            if (node.Ui.Placeholder is not null)
            {
                projection["placeholder"] = node.Ui.Placeholder;
            }
            if (node.Ui.Help is not null)
            {
                projection["help"] = node.Ui.Help;
            }
        }
        var carries = Carries.Where(keyword => node.Schema.ContainsKey(keyword)).ToList();
        if (carries.Count > 0)
        {
            projection["carries"] = new JsonArray(carries.Select(c => (JsonNode?)c).ToArray());
        }
        if (node.Children.Count > 0)
        {
            projection["children"] = new JsonArray(node.Children.Select(child => (JsonNode?)Project(child)).ToArray());
        }
        if (node.Options is { Count: > 0 })
        {
            projection["options"] = new JsonArray(node.Options.Select(option => (JsonNode?)Project(option)).ToArray());
        }
        if (node.ItemNode is not null)
        {
            projection["item"] = Project(node.ItemNode);
        }
        return projection;
    }

    /// <summary>
    /// Stable error projection for fixtures: no messages (implementation-specific text),
    /// sorted by pointer, keyword, scope, nodeId. The fixture files are stored in the
    /// same order the TypeScript runner produces (localeCompare on ASCII lower-case
    /// pointers and keywords equals ordinal order).
    /// </summary>
    public static JsonArray ProjectErrors(IReadOnlyList<ValidationError> errors)
    {
        var sorted = errors
            .OrderBy(error => error.Pointer, StringComparer.Ordinal)
            .ThenBy(error => error.Keyword, StringComparer.Ordinal)
            .ThenBy(error => error.Scope == ValidationScope.Local ? "local" : "parent", StringComparer.Ordinal)
            .ThenBy(error => error.NodeId, StringComparer.Ordinal)
            .Select(error => (JsonNode?)new JsonObject
            {
                ["pointer"] = error.Pointer,
                ["nodeId"] = error.NodeId,
                ["keyword"] = error.Keyword,
                ["scope"] = error.Scope == ValidationScope.Local ? "local" : "parent",
            })
            .ToArray();
        return new JsonArray(sorted);
    }
}
