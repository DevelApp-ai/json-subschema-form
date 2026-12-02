using System.Text.Json.Nodes;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Core.Tests;

/// <summary>
/// M7: dedicated array operations. Mirrors packages/core/tests/engineArrayOps.test.ts
/// 1:1; the 018 fixture replays the same semantics through both conformance
/// runners, so the TS core and this port cannot drift.
/// </summary>
public class EngineArrayOpsTests
{
    private static JsonObject ArraySchema()
    {
        return JsonNode.Parse("""
        {
          "type": "object",
          "properties": {
            "tags": { "type": "array", "items": { "type": "string" } },
            "nums": { "type": "array", "items": { "type": "integer" } },
            "flags": { "type": "array", "items": { "type": "boolean" } },
            "groups": { "type": "array", "items": { "type": "object" } },
            "lists": { "type": "array", "items": { "type": "array" } },
            "pairs": { "type": "array", "items": { "type": "integer" }, "minItems": 2 }
          }
        }
        """)!.AsObject();
    }

    private static (IFormEngine Engine, List<EngineEvent> Events) EngineWith(JsonNode? initialData = null)
    {
        var engine = FormEngineFactory.Create(ArraySchema(), initialData);
        var events = new List<EngineEvent>();
        engine.Subscribe(events.Add);
        return (engine, events);
    }

    [Fact]
    public void AddItemAppendsTheTemplateDefaultForEveryKind()
    {
        var (engine, _) = EngineWith();
        engine.AddItem("/tags");
        engine.AddItem("/nums");
        engine.AddItem("/flags");
        engine.AddItem("/groups");
        engine.AddItem("/lists");
        var data = engine.GetData()!.AsObject();
        Assert.Equal("", data["tags"]!.AsArray()[0]!.GetValue<string>());
        Assert.Equal(0, data["nums"]!.AsArray()[0]!.GetValue<double>());
        Assert.False(data["flags"]!.AsArray()[0]!.GetValue<bool>());
        Assert.Empty(data["groups"]!.AsArray()[0]!.AsObject());
        Assert.Empty(data["lists"]!.AsArray()[0]!.AsArray());
    }

    [Fact]
    public void AddItemInsertsAtAnIndexAndClampsOutOfRange()
    {
        var (engine, _) = EngineWith(JsonNode.Parse("""{"tags":["a","b"]}"""));
        engine.AddItem("/tags", 0, JsonValue.Create("z"));
        Assert.Equal("""{"tags":["z","a","b"]}""", engine.GetData()!.ToJsonString());
        engine.AddItem("/tags", 99, JsonValue.Create("end"));
        Assert.Equal("""{"tags":["z","a","b","end"]}""", engine.GetData()!.ToJsonString());
        engine.AddItem("/tags", -5, JsonValue.Create("front"));
        Assert.Equal("""{"tags":["front","z","a","b","end"]}""", engine.GetData()!.ToJsonString());
    }

    [Fact]
    public void AddItemCreatesAMissingArrayButAJsonNullLocationIsANoOp()
    {
        var (engine, _) = EngineWith();
        engine.AddItem("/tags", null, JsonValue.Create("x"));
        Assert.Equal("""{"tags":["x"]}""", engine.GetData()!.ToJsonString());

        var (nullAt, _) = EngineWith(JsonNode.Parse("""{"tags":null}"""));
        nullAt.AddItem("/tags", null, JsonValue.Create("x"));
        Assert.Equal("""{"tags":null}""", nullAt.GetData()!.ToJsonString());
    }

    [Fact]
    public void AddItemEmitsNodeChangedAndValidatesTheOwningNode()
    {
        var (engine, events) = EngineWith(JsonNode.Parse("""{"pairs":[1,2]}"""));
        engine.AddItem("/pairs", null, JsonValue.Create(3.0));
        Assert.Contains(events, e => e is EngineEvent.NodeChanged n && n.Pointer == "/pairs");
        Assert.Contains(events, e => e is EngineEvent.ErrorsUpdated);
        Assert.Empty(engine.GetErrors());
    }

    [Fact]
    public void RemoveItemRemovesAtTheIndexAndNoOpsOutOfRange()
    {
        var (engine, _) = EngineWith(JsonNode.Parse("""{"tags":["a","b","c"]}"""));
        engine.RemoveItem("/tags", 1);
        Assert.Equal("""{"tags":["a","c"]}""", engine.GetData()!.ToJsonString());
        engine.RemoveItem("/tags", 5);
        engine.RemoveItem("/tags", -1);
        engine.RemoveItem("/missing", 0);
        Assert.Equal("""{"tags":["a","c"]}""", engine.GetData()!.ToJsonString());
    }

    [Fact]
    public void RemoveItemSurfacesTheOwningNodesValidationError()
    {
        var (engine, _) = EngineWith(JsonNode.Parse("""{"pairs":[1,2]}"""));
        engine.RemoveItem("/pairs", 1);
        var error = Assert.Single(engine.GetErrors());
        Assert.Equal("minItems", error.Keyword);
        Assert.Equal("/pairs", error.Pointer);
        Assert.Equal(ValidationScope.Local, error.Scope);
    }

    [Fact]
    public void MoveItemMovesForwardAndBackwardAndNoOpsOutOfRange()
    {
        var (engine, _) = EngineWith(JsonNode.Parse("""{"tags":["a","b","c"]}"""));
        engine.MoveItem("/tags", 0, 2);
        Assert.Equal("""{"tags":["b","c","a"]}""", engine.GetData()!.ToJsonString());
        engine.MoveItem("/tags", 2, 0);
        Assert.Equal("""{"tags":["a","b","c"]}""", engine.GetData()!.ToJsonString());
        engine.MoveItem("/tags", 0, 0);
        engine.MoveItem("/tags", -1, 0);
        engine.MoveItem("/tags", 0, 9);
        Assert.Equal("""{"tags":["a","b","c"]}""", engine.GetData()!.ToJsonString());
    }
}
