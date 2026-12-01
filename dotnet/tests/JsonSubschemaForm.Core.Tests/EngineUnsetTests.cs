using System.Text.Json.Nodes;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Core.Tests;

/// <summary>
/// Pins the M6 addition: Unset makes a location absent (the port of the
/// TypeScript core storing undefined), unlike Change(pointer, null) which
/// stores an explicit JSON null.
/// </summary>
public class EngineUnsetTests
{
    private static JsonObject Schema()
    {
        return JsonNode.Parse("""
            { "type": "object", "required": ["name"], "properties": { "name": { "type": "string" }, "age": { "type": "integer" } } }
            """)!.AsObject();
    }

    [Fact]
    public void UnsetRemovesTheLocationWhileChangeNullKeepsIt()
    {
        var engine = FormEngineFactory.Create(Schema(), new JsonObject { ["age"] = 5 });

        engine.Unset("/age");
        Assert.False(engine.Peek()!.AsObject().ContainsKey("age"));
        Assert.False(Pointer.TryGetPointer(engine.Peek(), "/age", out _));

        engine.Change("/age", null);
        Assert.True(engine.Peek()!.AsObject().ContainsKey("age"));
        Assert.Null(engine.Peek()!.AsObject()["age"]);
    }

    [Fact]
    public void UnsetMissingLocationIsANoOpAndRevalidationSeesRequired()
    {
        var engine = FormEngineFactory.Create(Schema());

        engine.Unset("/age");
        engine.Unset("/nested/deep");
        Assert.True(engine.GetData() is JsonObject);

        engine.Unset("/name");
        var errors = engine.ValidateAll();
        Assert.Contains(errors, e => e.Pointer == "/name" && e.Keyword == "required");
    }
}
