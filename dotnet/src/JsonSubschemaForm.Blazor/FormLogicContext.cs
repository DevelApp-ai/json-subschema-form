using System.Text.Json.Nodes;
using JsonSubschemaForm.Core;
using Microsoft.AspNetCore.Components;

namespace JsonSubschemaForm.Blazor;

/// <summary>
/// The cascading form context: the engine (single source of truth), the
/// per-node store factory, and the merged widget registry. Blazor's port of
/// the React adapter's FormContextValue.
/// </summary>
public sealed class FormLogicContext
{
    internal FormLogicContext(
        IFormEngine engine,
        NodeStoreFactory nodeStores,
        IReadOnlyDictionary<string, Type> widgets,
        JsonObject schema,
        JsonNode? initialData,
        JsonObject? uiSchema,
        IDictionary<string, Type>? widgetOverrides)
    {
        Engine = engine;
        NodeStores = nodeStores;
        Widgets = widgets;
        Schema = schema;
        InitialData = initialData;
        UiSchema = uiSchema;
        WidgetOverrides = widgetOverrides;
    }

    public IFormEngine Engine { get; }

    public NodeStoreFactory NodeStores { get; }

    public IReadOnlyDictionary<string, Type> Widgets { get; }

    // Identity references for JsfForm's rebuild-if-changed memoization.
    internal JsonObject Schema { get; }
    internal JsonNode? InitialData { get; }
    internal JsonObject? UiSchema { get; }
    internal IDictionary<string, Type>? WidgetOverrides { get; }
}

/// <summary>
/// Engine array operations bound to the node's pointer (M7): widgets express
/// intent (add/remove/move) instead of rebuilding the array through OnChange.
/// Out-of-range indexes are no-ops in the engine.
/// </summary>
public sealed record ArrayOperations(
    Action<int?, JsonNode?> AddItem,
    Action<int> RemoveItem,
    Action<int, int> MoveItem);

/// <summary>
/// Props for every widget component (defaults and overrides alike). Mirrors
/// the React adapter's RenderObjectProps: widgets receive their data slice,
/// errors, a change function, and pre-rendered child fragments, nothing more.
/// </summary>
public sealed class WidgetProps
{
    public required SubschemaNode Node { get; init; }

    /// <summary>Live slice of the data document at this node's pointer (read-only; engine-owned).</summary>
    public JsonNode? Value { get; init; }

    public IReadOnlyList<ValidationError> Errors { get; init; } = Array.Empty<ValidationError>();

    /// <summary>Sets this node's location to a new value via the engine.</summary>
    public required Action<JsonNode?> OnChange { get; init; }

    /// <summary>Makes this node's location absent (the TS core stores undefined; used for cleared fields).</summary>
    public Action? OnRemove { get; init; }

    /// <summary>Array operations bound to this node's pointer (array nodes).</summary>
    public ArrayOperations? Operations { get; init; }

    /// <summary>Pre-rendered group children (already filtered for hidden).</summary>
    public RenderFragment? ChildContent { get; init; }

    /// <summary>Pre-rendered content by index: options branches and array items.</summary>
    public RenderFragment<int>? RenderIndexed { get; init; }

    /// <summary>Array item template node (array nodes).</summary>
    public SubschemaNode? ItemNode { get; init; }

    /// <summary>Visible option branches (options nodes; hidden branches filtered).</summary>
    public IReadOnlyList<SubschemaNode>? Options { get; init; }

    private static readonly UiNode EmptyFieldUi = new() { Kind = "field" };

    /// <summary>UISchema extras for field nodes; an empty rule set when the node is not a field (mirrors the TS fieldUi).</summary>
    public UiNode FieldUi => Node.Ui.Kind == "field" ? Node.Ui : EmptyFieldUi;

    /// <summary>Default value appended by the array widget's Add button. Port of the TS defaultItemValue.</summary>
    public static JsonNode? DefaultItemValue(SubschemaNode? itemNode)
    {
        var kind = itemNode?.Kind ?? "any";
        return kind switch
        {
            "string" => JsonValue.Create(string.Empty),
            "integer" or "number" => JsonValue.Create(0.0),
            "boolean" => JsonValue.Create(false),
            "object" => new JsonObject(),
            "array" => new JsonArray(),
            _ => JsonValue.Create(string.Empty),
        };
    }
}

/// <summary>The widget registry: widget name to component type, merged over the defaults.</summary>
public static class WidgetRegistry
{
    public static IReadOnlyDictionary<string, Type> Default { get; } = new Dictionary<string, Type>
    {
        ["text"] = typeof(TextWidget),
        ["number"] = typeof(NumberWidget),
        ["checkbox"] = typeof(CheckboxWidget),
        ["select"] = typeof(SelectWidget),
        ["textarea"] = typeof(TextareaWidget),
        ["date"] = typeof(DateWidget),
        ["datetime"] = typeof(DateTimeWidget),
        ["time"] = typeof(TimeWidget),
        ["email"] = typeof(EmailWidget),
        ["url"] = typeof(UrlWidget),
        ["password"] = typeof(PasswordWidget),
        ["radio"] = typeof(RadioWidget),
        ["range"] = typeof(RangeWidget),
        ["group"] = typeof(GroupWidget),
        ["options"] = typeof(OptionsWidget),
        ["array"] = typeof(ArrayWidget),
    };

    /// <summary>Default registry merged with consumer overrides (same mechanism as FormLogic's widgets prop).</summary>
    public static IReadOnlyDictionary<string, Type> Merge(IDictionary<string, Type>? overrides)
    {
        if (overrides is null || overrides.Count == 0)
        {
            return Default;
        }
        var merged = new Dictionary<string, Type>(Default);
        foreach (var (name, type) in overrides)
        {
            merged[name] = type;
        }
        return merged;
    }

    /// <summary>Resolves a widget by name, falling back to text (mirrors the TS widgets[name] ?? widgets.text).</summary>
    public static Type Resolve(IReadOnlyDictionary<string, Type> registry, string? name)
    {
        return name is not null && registry.TryGetValue(name, out var type) ? type : registry["text"];
    }
}
