using System.Text.Json.Nodes;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Core.Tests;

/// <summary>
/// C#-specific unit tests for behavior the fixtures do not pin directly:
/// cloning boundaries, event sequences, $ref errors, and pointer mechanics.
/// The behavioral spec itself is the shared fixture suite.
/// </summary>
public class EngineUnitTests
{
    private static JsonObject Schema(string json)
    {
        return JsonNode.Parse(json)!.AsObject();
    }

    private static JsonNode Value(string json)
    {
        return JsonNode.Parse(json)!;
    }

    [Fact]
    public void RecursiveRefThrowsAtSplitTime()
    {
        var schema = Schema("""
        {
          "type": "object",
          "properties": {
            "node": { "$ref": "#" }
          }
        }
        """);
        Assert.Throws<RefResolutionError>(() => FormEngineFactory.Create(schema));
    }

    [Fact]
    public void GetDataReturnsADeepClone()
    {
        var engine = FormEngineFactory.Create(
            Schema("""{ "type": "object", "properties": { "name": { "type": "string" } } }"""),
            Value("""{ "name": "Lars" }"""));
        engine.GetData()!.AsObject()["name"] = "mutated";
        Assert.Equal("Lars", Json.TryGetString(engine.Peek()!.AsObject()["name"], out var name) ? name : "");
    }

    [Fact]
    public void ChangeEmitsNodeChangedThenNodeValidatedThenErrorsUpdated()
    {
        var engine = FormEngineFactory.Create(
            Schema("""{ "type": "object", "properties": { "age": { "type": "integer", "minimum": 0 } } }"""),
            new JsonObject());
        var events = new List<EngineEvent>();
        engine.Subscribe(events.Add);
        engine.Change("/age", Value("-1"));
        Assert.Collection(events,
            e => Assert.Equal("nodeChanged", Assert.IsType<EngineEvent.NodeChanged>(e).Type()),
            e => Assert.Equal("nodeValidated", Assert.IsType<EngineEvent.NodeValidated>(e).Type()),
            e => Assert.IsType<EngineEvent.ErrorsUpdated>(e));
        var errors = engine.GetErrors();
        Assert.Equal("minimum", Assert.Single(errors).Keyword);
        Assert.Equal("/age", Assert.Single(errors).Pointer);
    }

    [Fact]
    public void DisposeStopsDelivery()
    {
        var engine = FormEngineFactory.Create(
            Schema("""{ "type": "object", "properties": { "a": { "type": "string" } } }"""),
            new JsonObject());
        var count = 0;
        var subscription = engine.Subscribe(_ => count++);
        subscription.Dispose();
        engine.Change("/a", "x");
        Assert.Equal(0, count);
    }

    [Fact]
    public void ChangeBuildsMissingContainers()
    {
        var engine = FormEngineFactory.Create(
            Schema("""{ "type": "object", "properties": { "hobbies": { "type": "array", "items": { "type": "string" } } } }"""),
            new JsonObject());
        engine.Change("/hobbies/0", "chess");
        var data = engine.GetData()!.AsObject();
        Assert.Equal("chess", Json.TryGetString(data["hobbies"]!.AsArray()[0], out var hobby) ? hobby : "");
    }

    [Fact]
    public void OptionBranchesGetHashIndexes()
    {
        var engine = FormEngineFactory.Create(
            Schema("""
            {
              "type": "object",
              "properties": {
                "payment": {
                  "anyOf": [
                    { "type": "string" },
                    { "type": "object", "properties": { "card": { "type": "string" } } }
                  ]
                }
              }
            }
            """));
        var options = engine.GetTree().Children[0].Options!;
        Assert.Equal("/payment", engine.GetTree().Children[0].Id);
        Assert.Equal("/payment#0", options[0].Id);
        Assert.Equal("/payment#1", options[1].Id);
    }

    [Fact]
    public void SubmitSucceedsReturnsASnapshot()
    {
        var engine = FormEngineFactory.Create(
            Schema("""{ "type": "object", "properties": { "name": { "type": "string" } }, "required": ["name"] }"""),
            Value("""{ "name": "Lars" }"""));
        var result = engine.Submit();
        Assert.True(result.Ok);
        Assert.Equal("""{"name":"Lars"}""", result.Data!.ToJsonString());
        result.Data.AsObject()["name"] = "mutated";
        Assert.Equal("Lars", Json.TryGetString(engine.Peek()!.AsObject()["name"], out var name) ? name : "");
    }

    [Fact]
    public void UiSchemaIsRenderOnly()
    {
        var schema = Schema("""
        {
          "type": "object",
          "properties": { "secret": { "type": "string" }, "age": { "type": "integer" } },
          "required": ["secret"]
        }
        """);
        var engine = FormEngineFactory.Create(schema, new JsonObject(), new CreateEngineOptions
        {
            UiSchema = (JsonObject)Value("""{ "/secret": { "hidden": true }, "/age": { "widget": "text" } }"""),
        });
        Assert.True(engine.GetTree().Children[0].Ui.Hidden);
        Assert.Equal("text", engine.GetTree().Children[1].Ui.Widget);
        // Hidden fields still validate: the missing required property blocks submit.
        var result = engine.Submit();
        Assert.False(result.Ok);
        Assert.Equal("required", Assert.Single(result.Errors).Keyword);
    }

}

internal static class EngineEventExtensions
{
    /// <summary>Lowercase event type name, mirroring the TS union tags.</summary>
    public static string Type(this EngineEvent engineEvent)
    {
        return engineEvent switch
        {
            EngineEvent.NodeChanged => "nodeChanged",
            EngineEvent.NodeValidated => "nodeValidated",
            EngineEvent.ErrorsUpdated => "errorsUpdated",
            EngineEvent.SubmitBlocked => "submitBlocked",
            EngineEvent.SubmitSucceeded => "submitSucceeded",
            _ => throw new ArgumentOutOfRangeException(nameof(engineEvent)),
        };
    }
}
