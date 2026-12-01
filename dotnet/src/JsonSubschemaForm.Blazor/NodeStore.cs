using JsonSubschemaForm.Core;

namespace JsonSubschemaForm.Blazor;

/// <summary>True when <paramref name="pointer"/> lies inside the subtree of <paramref name="nodePointer"/> ("" is the root).</summary>
public static class NodeStore
{
    public static bool PointerWithin(string nodePointer, string pointer)
    {
        if (nodePointer == "")
        {
            return true;
        }
        return pointer == nodePointer || pointer.StartsWith(nodePointer + "/", StringComparison.Ordinal);
    }

    /// <summary>Order-insensitive signature of an error set: pointer:keyword:scope, sorted, joined with "|".</summary>
    public static string ErrorSignature(IEnumerable<ValidationError> errors)
    {
        var parts = errors
            .Select(e => $"{e.Pointer}:{e.Keyword}:{e.Scope.ToString().ToLowerInvariant()}")
            .Order(StringComparer.Ordinal);
        return string.Join("|", parts);
    }
}

/// <summary>
/// One node-scoped external store, the port of the React adapter's store.ts.
/// A version counter bumps when an engine event concerns this node: changes
/// inside the subtree, validations of this node or descendants, or a change
/// to this node's error signature. Blazor-free logic so it stays unit-testable.
/// </summary>
public sealed class ExternalStore
{
    private readonly Action<EngineEvent> _handler;
    private readonly List<Action> _listeners = new();
    private string _signature = "";
    private long _version;
    private IDisposable? _subscription;

    private ExternalStore(IFormEngine engine, string nodeId)
    {
        _handler = engineEvent => OnEvent(nodeId, engineEvent);
        _subscription = engine.Subscribe(_handler);
    }

    public static ExternalStore Create(IFormEngine engine, string nodeId)
    {
        return new ExternalStore(engine, nodeId);
    }

    public long GetVersion()
    {
        return _version;
    }

    public IDisposable Subscribe(Action listener)
    {
        _listeners.Add(listener);
        return new Unsubscriber(() => _listeners.Remove(listener));
    }

    private void OnEvent(string nodeId, EngineEvent engineEvent)
    {
        switch (engineEvent)
        {
            case EngineEvent.NodeChanged nodeChanged when NodeStore.PointerWithin(nodeId, nodeChanged.Pointer):
                Notify();
                return;
            case EngineEvent.NodeValidated nodeValidated when nodeValidated.NodeId == nodeId
                || nodeValidated.NodeId.StartsWith(nodeId + "/", StringComparison.Ordinal):
                Notify();
                return;
            case EngineEvent.ErrorsUpdated errorsUpdated:
                var next = NodeStore.ErrorSignature(errorsUpdated.Errors.Where(e => e.NodeId == nodeId));
                if (next != _signature)
                {
                    _signature = next;
                    Notify();
                }
                return;
        }
    }

    private void Notify()
    {
        _version++;
        foreach (var listener in _listeners.ToList())
        {
            listener();
        }
    }

    private sealed class Unsubscriber(Action dispose) : IDisposable
    {
        public void Dispose() => dispose();
    }
}

/// <summary>Cached per node id for the lifetime of the engine, like the TS createNodeStoreFactory.</summary>
public sealed class NodeStoreFactory(IFormEngine engine)
{
    private readonly Dictionary<string, ExternalStore> _stores = new();

    public ExternalStore Get(string nodeId)
    {
        if (_stores.TryGetValue(nodeId, out var existing))
        {
            return existing;
        }
        var store = ExternalStore.Create(engine, nodeId);
        _stores[nodeId] = store;
        return store;
    }
}
