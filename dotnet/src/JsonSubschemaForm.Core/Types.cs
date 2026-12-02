using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>Where a validation error is scoped: within one node, or a cross-node rule.</summary>
public enum ValidationScope
{
    Local,
    Parent,
}

/// <summary>One UISchema rule; see <see cref="UiSchema"/> for keying. Render-only.</summary>
public sealed class UiRule
{
    /// <summary>Field widget name, resolved against the adapter's widget registry.</summary>
    public string? Widget { get; set; }

    /// <summary>Replaces the label text on the node and its UINode.</summary>
    public string? Label { get; set; }

    /// <summary>Omits the node from rendering; data and validation are unchanged.</summary>
    public bool? Hidden { get; set; }

    /// <summary>Stable sort weight among group siblings; default 0.</summary>
    public double? Order { get; set; }

    /// <summary>Input placeholder (text and number widgets).</summary>
    public string? Placeholder { get; set; }

    /// <summary>Helper text rendered under the field.</summary>
    public string? Help { get; set; }

    /// <summary>Extra class names for the widget's root element.</summary>
    public string? ClassNames { get; set; }

    public static UiRule Empty { get; } = new();
}

/// <summary>
/// Normalized UI node produced by the default UISchema generator, then refined
/// by UISchema rules. Optional keys stay null until a rule sets them, mirroring
/// the TypeScript core's "only present when set" contract.
/// </summary>
public sealed class UiNode
{
    /// <summary>"field", "group", or "options".</summary>
    public required string Kind { get; init; }

    public string? Label { get; set; }

    /// <summary>Field widget name (kind "field").</summary>
    public string? Widget { get; set; }

    /// <summary>Group children (kind "group").</summary>
    public List<UiNode>? Children { get; set; }

    /// <summary>Option branch UINodes (kind "options").</summary>
    public List<UiNode>? Options { get; set; }

    public bool? Hidden { get; set; }

    public string? Placeholder { get; set; }

    public string? Help { get; set; }

    public string? ClassNames { get; set; }
}

/// <summary>
/// A self-contained subschema at a known location in the data document.
/// <see cref="Schema"/> has all $refs inlined, so node validation never
/// depends on another node's schema.
/// </summary>
public sealed class SubschemaNode
{
    /// <summary>Stable node id. The pointer (plus "#i" for option branches).</summary>
    public required string Id { get; init; }

    /// <summary>JSON Pointer (RFC 6901) into the data document. "" is the root.</summary>
    public required string Pointer { get; init; }

    /// <summary>Structural kind: object, array, string, integer, number, boolean, null, any, options.</summary>
    public required string Kind { get; init; }

    /// <summary>Render label; UISchema label rules override it.</summary>
    public string? Label { get; set; }

    /// <summary>True when the parent schema lists this location in its required array.</summary>
    public bool Required { get; init; }

    /// <summary>Self-contained subschema (refs already resolved).</summary>
    public required JsonObject Schema { get; init; }

    public List<SubschemaNode> Children { get; } = new();

    /// <summary>Present when kind is "options" (anyOf/oneOf branches).</summary>
    public List<SubschemaNode>? Options { get; init; }

    /// <summary>Array item template; pointer ends in "/-" (append marker).</summary>
    public SubschemaNode? ItemNode { get; init; }

    public required UiNode Ui { get; init; }
}

/// <summary>A routed validation error.</summary>
public sealed record ValidationError(
    string Pointer,
    string SchemaPath,
    string Keyword,
    string Message,
    ValidationScope Scope,
    string NodeId);

/// <summary>Result of <see cref="IFormEngine.Submit"/>. Data is a deep copy, present when ok.</summary>
public sealed record SubmitResult(bool Ok, IReadOnlyList<ValidationError> Errors, JsonNode? Data = null);

/// <summary>Engine events, mirroring the TypeScript core's contract.</summary>
public abstract record EngineEvent
{
    public sealed record NodeChanged(string Pointer) : EngineEvent;

    public sealed record NodeValidated(string NodeId, IReadOnlyList<ValidationError> Errors) : EngineEvent;

    /// <summary>The accumulated error state changed; carries the full current set.</summary>
    public sealed record ErrorsUpdated(IReadOnlyList<ValidationError> Errors) : EngineEvent;

    public sealed record SubmitBlocked(IReadOnlyList<ValidationError> Errors) : EngineEvent;

    public sealed record SubmitSucceeded(JsonNode? Data) : EngineEvent;
}

/// <summary>The engine contract, mirroring the TypeScript core 1:1.</summary>
public interface IFormEngine
{
    SubschemaNode GetTree();

    /// <summary>Deep copy of the data document (the single source of truth).</summary>
    JsonNode? GetData();

    /// <summary>
    /// Raw internal data reference. Read-only by convention! Adapters bind to
    /// engine events and per-node version counters instead of slice identity
    /// (JsonNode values cannot be shared across documents).
    /// </summary>
    JsonNode? Peek();

    void Change(string pointer, JsonNode? value);

    /// <summary>
    /// Makes the location at a pointer absent (the TypeScript core stores
    /// undefined). Use for cleared fields: required/type checks treat an
    /// absent location as missing, unlike a JSON null. Validates the owning
    /// node exactly like <see cref="Change"/>.
    /// </summary>
    void Unset(string pointer);

    /// <summary>
    /// Dedicated array operations (D0 decision #3, M7). Each op mutates the
    /// array at the pointer, emits NodeChanged for it, and validates the
    /// owning node, exactly like <see cref="Change"/>. Out-of-range indexes
    /// are no-ops; the TypeScript core mirrors this 1:1.
    /// </summary>
    /// <param name="pointer">JSON Pointer to the array location.</param>
    /// <param name="index">
    /// Insert index: null appends; otherwise clamped to [0, length].
    /// </param>
    /// <param name="value">
    /// Explicit item value; null (or omitted) derives the item template's
    /// default, same mapping as the adapters' DefaultItemValue.
    /// </param>
    void AddItem(string pointer, int? index = null, JsonNode? value = null);

    /// <summary>Removes the item at the index; no-op when out of range.</summary>
    void RemoveItem(string pointer, int index);

    /// <summary>Moves the item at <paramref name="from"/> to <paramref name="to"/>; no-op when either is out of range.</summary>
    void MoveItem(string pointer, int from, int to);

    IDisposable Subscribe(Action<EngineEvent> listener);

    /// <summary>Validates one node's subschema against its slice and updates its error entry.</summary>
    IReadOnlyList<ValidationError> ValidateNode(string nodeId);

    /// <summary>Revalidates every structural node; rebuilds the error state.</summary>
    IReadOnlyList<ValidationError> ValidateAll();

    /// <summary>ValidateAll + submit event; returns a data snapshot on success.</summary>
    SubmitResult Submit();

    /// <summary>Accumulated error state since the last validation calls.</summary>
    IReadOnlyList<ValidationError> GetErrors();
}
