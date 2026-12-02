using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>Options for <see cref="FormEngineFactory.Create"/>.</summary>
public sealed record CreateEngineOptions
{
    /// <summary>
    /// UISchema: node id (JSON Pointer, "#i" for option branches, "" for the
    /// root) to render-only rule. Applied at split time by the core, so every
    /// adapter sees identical UINodes. Never affects validation, data, or
    /// submit. See <see cref="UiRule"/> for the rule vocabulary.
    /// </summary>
    public JsonObject? UiSchema { get; init; }

    /// <summary>Custom validation backend. Defaults to <see cref="BuiltInValidator"/>.</summary>
    public IValidator? Validator { get; init; }
}

/// <summary>
/// Creates form engines. The engine owns the data document as the single
/// source of truth; components render slices and report changes by pointer.
/// Change() validates the owning node; ValidateAll()/Submit() cover the whole
/// tree including cross-node rules.
/// </summary>
public static class FormEngineFactory
{
    public static IFormEngine Create(
        JsonObject schema,
        JsonNode? initialData = null,
        CreateEngineOptions? options = null)
    {
        return new FormEngine(schema, initialData, options);
    }
}

internal sealed class FormEngine : IFormEngine
{
    private readonly SubschemaNode _tree;
    private readonly ValidationDeps _deps;
    private readonly HashSet<Action<EngineEvent>> _listeners = new();
    private readonly Dictionary<string, List<ValidationError>> _errorStore = new();
    private JsonNode? _data;

    public FormEngine(JsonObject schema, JsonNode? initialData, CreateEngineOptions? options)
    {
        _tree = Splitter.SplitRoot(schema, options?.UiSchema);
        _deps = new ValidationDeps(options?.Validator ?? new BuiltInValidator());
        // JsonNode values cannot be shared across documents, so the engine
        // clones at the boundary; the TS core stores the reference instead.
        _data = initialData?.DeepClone() ?? new JsonObject();
    }

    public SubschemaNode GetTree() => _tree;

    public JsonNode? GetData() => _data?.DeepClone();

    public JsonNode? Peek() => _data;

    public void Unset(string pointer)
    {
        // The TS core stores undefined (absent); JsonNode cannot, so removal
        // is explicit. See the M6 decisions in ARCHITECTURE.md.
        _data = Pointer.RemovePointer(_data, pointer);
        Emit(new EngineEvent.NodeChanged(pointer));
        var owner = Validation.FindOwner(_tree, pointer);
        if (owner is not null)
        {
            ValidateNode(owner.Id);
        }
    }

    public void Change(string pointer, JsonNode? value)
    {
        _data = Pointer.SetPointer(_data, pointer, value?.DeepClone());
        Emit(new EngineEvent.NodeChanged(pointer));
        var owner = Validation.FindOwner(_tree, pointer);
        if (owner is not null)
        {
            ValidateNode(owner.Id);
        }
    }

    /// <summary>
    /// Default value for one array item, derived from the item template's
    /// kind. Same mapping as the adapters' DefaultItemValue; pinned by the
    /// 018 fixture so the TS core and this port agree.
    /// </summary>
    private static JsonNode? DefaultItemValue(SubschemaNode? itemNode)
    {
        return itemNode?.Kind switch
        {
            "integer" or "number" => JsonValue.Create(0.0),
            "boolean" => JsonValue.Create(false),
            "object" => new JsonObject(),
            "array" => new JsonArray(),
            "string" or null => JsonValue.Create(string.Empty),
            _ => JsonValue.Create(string.Empty),
        };
    }

    /// <summary>
    /// Current mutable array at the pointer. Returns null when the op is a
    /// no-op: the location exists but is not an array, or (unless
    /// <paramref name="create"/>) the location is missing. When the location
    /// is missing and create is true, a new array is stored at the pointer
    /// (mirroring the TS core creating the container on addItem).
    /// </summary>
    private JsonArray? CurrentArray(string pointer, bool create)
    {
        var found = Pointer.TryGetPointer(_data, pointer, out var current);
        if (!found)
        {
            // The TS core sees undefined: addItem creates the container,
            // removeItem/moveItem are no-ops.
            if (!create)
            {
                return null;
            }
            var created = new JsonArray();
            _data = Pointer.SetPointer(_data, pointer, created);
            return created;
        }
        // Found: JSON null is an existing location, so every op is a no-op
        // (the TS core's Array.isArray(null) === false).
        return current as JsonArray;
    }

    /// <summary>Shared tail of the array ops: NodeChanged + owner validation, like Change.</summary>
    private void AfterArrayMutation(string pointer)
    {
        Emit(new EngineEvent.NodeChanged(pointer));
        var owner = Validation.FindOwner(_tree, pointer);
        if (owner is not null)
        {
            ValidateNode(owner.Id);
        }
    }

    public void AddItem(string pointer, int? index = null, JsonNode? value = null)
    {
        var array = CurrentArray(pointer, create: true);
        if (array is null)
        {
            return;
        }
        var owner = Validation.FindOwner(_tree, pointer);
        var item = value?.DeepClone() ?? DefaultItemValue(owner?.ItemNode);
        var at = index ?? array.Count;
        at = Math.Clamp(at, 0, array.Count);
        array.Insert(at, item);
        AfterArrayMutation(pointer);
    }

    public void RemoveItem(string pointer, int index)
    {
        var array = CurrentArray(pointer, create: false);
        if (array is null || index < 0 || index >= array.Count)
        {
            return;
        }
        array.RemoveAt(index);
        AfterArrayMutation(pointer);
    }

    public void MoveItem(string pointer, int from, int to)
    {
        var array = CurrentArray(pointer, create: false);
        if (array is null || from < 0 || from >= array.Count || to < 0 || to >= array.Count || from == to)
        {
            return;
        }
        var item = array[from];
        array.RemoveAt(from);
        // JsonNode values cannot be shared across parents: re-attach detached node.
        array.Insert(to, item);
        AfterArrayMutation(pointer);
    }

    public IDisposable Subscribe(Action<EngineEvent> listener)
    {
        _listeners.Add(listener);
        return new Subscription(() => _listeners.Remove(listener));
    }

    public IReadOnlyList<ValidationError> ValidateNode(string nodeId)
    {
        var node = Validation.FindNodeById(_tree, nodeId);
        if (node is null)
        {
            return Array.Empty<ValidationError>();
        }
        var errors = Validation.ValidateNode(_deps, _tree, _data, node);
        _errorStore[node.Id] = errors.ToList();
        Emit(new EngineEvent.NodeValidated(node.Id, errors));
        Emit(new EngineEvent.ErrorsUpdated(AccumulatedErrors()));
        return errors;
    }

    public IReadOnlyList<ValidationError> ValidateAll()
    {
        var errors = Validation.ValidateTree(_deps, _tree, _data);
        _errorStore.Clear();
        foreach (var error in errors)
        {
            if (!_errorStore.TryGetValue(error.NodeId, out var bucket))
            {
                bucket = new List<ValidationError>();
                _errorStore[error.NodeId] = bucket;
            }
            bucket.Add(error);
        }
        Emit(new EngineEvent.ErrorsUpdated(errors));
        return errors;
    }

    public SubmitResult Submit()
    {
        var errors = ValidateAll();
        if (errors.Count > 0)
        {
            Emit(new EngineEvent.SubmitBlocked(errors));
            return new SubmitResult(false, errors);
        }
        var snapshot = _data?.DeepClone();
        Emit(new EngineEvent.SubmitSucceeded(snapshot));
        return new SubmitResult(true, Array.Empty<ValidationError>(), snapshot);
    }

    public IReadOnlyList<ValidationError> GetErrors() => AccumulatedErrors();

    private IReadOnlyList<ValidationError> AccumulatedErrors()
    {
        var flat = new List<ValidationError>();
        foreach (var bucket in _errorStore.Values)
        {
            flat.AddRange(bucket);
        }
        return flat;
    }

    private void Emit(EngineEvent engineEvent)
    {
        foreach (var listener in _listeners.ToList())
        {
            listener(engineEvent);
        }
    }

    private sealed class Subscription(Action dispose) : IDisposable
    {
        public void Dispose() => dispose();
    }
}
