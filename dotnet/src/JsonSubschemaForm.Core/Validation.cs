using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>Dependencies for the validation orchestrator (validator backend).</summary>
public sealed record ValidationDeps(IValidator Validator);

/// <summary>
/// Validation orchestration and error routing, mirroring the TypeScript
/// core's validation.ts. Nodes that participate in tree validation exclude
/// option branches and array item templates: they are covered by their
/// parent's anyOf/oneOf and items evaluation.
/// </summary>
public static class Validation
{
    /// <summary>Structural nodes only (children, no option branches, no item templates).</summary>
    public static IEnumerable<SubschemaNode> ValidationNodes(SubschemaNode node)
    {
        yield return node;
        foreach (var child in node.Children)
        {
            foreach (var descendant in ValidationNodes(child))
            {
                yield return descendant;
            }
        }
    }

    /// <summary>Every node, including option branches and the array item template.</summary>
    public static IEnumerable<SubschemaNode> AllNodes(SubschemaNode node)
    {
        yield return node;
        if (node.ItemNode is not null)
        {
            foreach (var descendant in AllNodes(node.ItemNode))
            {
                yield return descendant;
            }
        }
        foreach (var child in node.Children)
        {
            foreach (var descendant in AllNodes(child))
            {
                yield return descendant;
            }
        }
        if (node.Options is not null)
        {
            foreach (var option in node.Options)
            {
                foreach (var descendant in AllNodes(option))
                {
                    yield return descendant;
                }
            }
        }
    }

    public static SubschemaNode? FindNodeById(SubschemaNode tree, string id)
    {
        return AllNodes(tree).FirstOrDefault(node => node.Id == id);
    }

    /// <summary>
    /// Deepest node whose pointer is a token-prefix of pointer; structural
    /// nodes win ties against option branches (first found at max depth).
    /// </summary>
    public static SubschemaNode? FindOwner(SubschemaNode tree, string pointer)
    {
        var tokens = Pointer.ParsePointer(pointer);
        SubschemaNode? best = null;
        var bestLength = -1;
        foreach (var node in AllNodes(tree))
        {
            var nodeTokens = Pointer.ParsePointer(node.Pointer);
            if (nodeTokens.Count > tokens.Count)
            {
                continue;
            }
            var isPrefix = true;
            for (var i = 0; i < nodeTokens.Count; i++)
            {
                if (nodeTokens[i] != tokens[i])
                {
                    isPrefix = false;
                    break;
                }
            }
            if (isPrefix && nodeTokens.Count > bestLength)
            {
                best = node;
                bestLength = nodeTokens.Count;
            }
        }
        return best;
    }

    private static ValidationError Route(RawValidationError raw, SubschemaNode tree)
    {
        var owner = FindOwner(tree, raw.Pointer);
        return new ValidationError(
            raw.Pointer,
            raw.SchemaPath,
            raw.Keyword,
            raw.Message,
            raw.Scope,
            owner?.Id ?? tree.Id);
    }

    private static string ErrorKey(ValidationError error)
    {
        return $"{error.Pointer}|{error.Keyword}|{error.Scope}|{error.NodeId}";
    }

    /// <summary>Parent and child subschemas intentionally overlap; identical errors must appear once.</summary>
    private static List<ValidationError> Dedupe(IEnumerable<ValidationError> errors)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var unique = new List<ValidationError>();
        foreach (var error in errors)
        {
            if (seen.Add(ErrorKey(error)))
            {
                unique.Add(error);
            }
        }
        return unique;
    }

    /// <summary>
    /// Validates one node's subschema against its data slice.
    /// Absence rule: a node is only validated when its instance location
    /// exists. Missing required properties are reported solely by the
    /// parent's required keyword (and routed to the child node), mirroring
    /// properties semantics.
    /// </summary>
    public static IReadOnlyList<ValidationError> ValidateNode(
        ValidationDeps deps,
        SubschemaNode tree,
        JsonNode? data,
        SubschemaNode node)
    {
        if (node.Pointer != "" && !Pointer.TryGetPointer(data, node.Pointer, out _))
        {
            return Array.Empty<ValidationError>();
        }
        var instance = Pointer.GetPointer(data, node.Pointer);
        var raw = deps.Validator.Validate(node.Schema, instance, node.Pointer);
        return raw.Select(error => Route(error, tree)).ToList();
    }

    /// <summary>Validates every structural node and returns deduplicated, routed errors.</summary>
    public static IReadOnlyList<ValidationError> ValidateTree(ValidationDeps deps, SubschemaNode tree, JsonNode? data)
    {
        var errors = new List<ValidationError>();
        foreach (var node in ValidationNodes(tree))
        {
            errors.AddRange(ValidateNode(deps, tree, data, node));
        }
        return Dedupe(errors);
    }
}
