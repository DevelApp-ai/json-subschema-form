using System.Text.Json.Nodes;
using JsonSubschemaForm.Blazor;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Blazor.Tests;

/// <summary>
/// Unit tests for the node store: the port of the React adapter's store.ts
/// (per-node version counters, subtree pointer matching, error signatures).
/// </summary>
public class NodeStoreTests
{
    private static IFormEngine Engine(JsonObject schema, JsonNode? data = null)
    {
        return FormEngineFactory.Create(schema, data);
    }

    private static JsonObject Schema()
    {
        return JsonNode.Parse("""
            { "type": "object", "properties": { "name": { "type": "string" }, "nested": { "type": "object", "properties": { "deep": { "type": "string" } } } } }
            """)!.AsObject();
    }

    [Fact]
    public void PointerWithinMatchesRootSubtreeAndExact()
    {
        Assert.True(NodeStore.PointerWithin("", "/anything"));
        Assert.True(NodeStore.PointerWithin("/nested", "/nested"));
        Assert.True(NodeStore.PointerWithin("/nested", "/nested/deep"));
        Assert.False(NodeStore.PointerWithin("/nested", "/nestedDeep"));
        Assert.False(NodeStore.PointerWithin("/nested", "/name"));
    }

    [Fact]
    public void ErrorSignatureIsOrderInsensitiveAndKeywordSensitive()
    {
        var a = new[]
        {
            new ValidationError("/a", "#", "type", "m1", ValidationScope.Local, "/a"),
            new ValidationError("/b", "#", "required", "m2", ValidationScope.Parent, "/b"),
        };
        var b = new[]
        {
            new ValidationError("/b", "#", "required", "different message", ValidationScope.Parent, "/b"),
            new ValidationError("/a", "#", "type", "x", ValidationScope.Local, "/a"),
        };
        Assert.Equal(NodeStore.ErrorSignature(a), NodeStore.ErrorSignature(b));

        var c = new[] { new ValidationError("/a", "#", "minLength", "m", ValidationScope.Local, "/a") };
        Assert.NotEqual(NodeStore.ErrorSignature(a), NodeStore.ErrorSignature(c));
    }

    [Fact]
    public void NodeChangedInsideSubtreeBumpsOnlyOwningStores()
    {
        var engine = Engine(Schema(), new JsonObject());
        var factory = new NodeStoreFactory(engine);
        var nameStore = factory.Get("/name");
        var nestedStore = factory.Get("/nested");
        var rootStore = factory.Get("");
        var nameVersion = nameStore.GetVersion();
        var nestedVersion = nestedStore.GetVersion();
        var rootVersion = rootStore.GetVersion();

        // NodeChanged(/nested/deep) plus the owner validation (NodeValidated
        // for /nested, whose subtree contains the changed pointer): the root
        // store ("") sees both, the nested store both, the name store neither.
        engine.Change("/nested/deep", JsonValue.Create("x"));

        Assert.Equal(nameVersion, nameStore.GetVersion());
        Assert.Equal(nestedVersion + 2, nestedStore.GetVersion());
        Assert.Equal(rootVersion + 2, rootStore.GetVersion());
    }

    [Fact]
    public void NodeValidatedForNodeAndDescendantsBumps()
    {
        var engine = Engine(Schema());
        var factory = new NodeStoreFactory(engine);
        var rootStore = factory.Get("");
        var nestedStore = factory.Get("/nested");
        var nameStore = factory.Get("/name");
        var rootVersion = rootStore.GetVersion();
        var nestedVersion = nestedStore.GetVersion();

        engine.ValidateNode("/nested");

        // The root store's subtree contains every node, like the TS root store.
        Assert.Equal(rootVersion + 1, rootStore.GetVersion());
        Assert.Equal(nestedVersion + 1, nestedStore.GetVersion());
        Assert.Equal(0, nameStore.GetVersion());
    }

    [Fact]
    public void ErrorsUpdatedBumpsOnlyWhenTheNodesSignatureChanges()
    {
        var schema = JsonNode.Parse("""
            { "type": "object", "required": ["name"], "properties": { "name": { "type": "string" }, "other": { "type": "string" } } }
            """)!.AsObject();
        var engine = Engine(schema);
        var factory = new NodeStoreFactory(engine);
        var nameStore = factory.Get("/name");
        var version = nameStore.GetVersion();

        // Same pointer/keyword/scope for /name: no bump, even with new messages.
        engine.ValidateAll();
        Assert.Equal(version + 1, nameStore.GetVersion());

        engine.ValidateAll();
        Assert.Equal(version + 1, nameStore.GetVersion());
    }

    [Fact]
    public void FactoryCachesStoresPerNodeId()
    {
        var engine = Engine(Schema());
        var factory = new NodeStoreFactory(engine);
        Assert.Same(factory.Get("/name"), factory.Get("/name"));
        Assert.NotSame(factory.Get("/name"), factory.Get("/nested"));
    }

    [Fact]
    public void SubscribeDeliversNotificationsUntilDisposed()
    {
        var engine = Engine(Schema(), new JsonObject());
        var factory = new NodeStoreFactory(engine);
        var store = factory.Get("/name");
        var count = 0;
        var unsubscribe = store.Subscribe(() => count++);

        // NodeChanged plus the owner validation (the /name leaf is its own
        // validation node): both events concern the /name store, like the
        // TS store whose version bumps twice under one batched re-render.
        engine.Change("/name", JsonValue.Create("Lars"));
        Assert.Equal(2, count);

        unsubscribe.Dispose();
        engine.Change("/name", JsonValue.Create("Bo"));
        Assert.Equal(2, count);
    }
}
