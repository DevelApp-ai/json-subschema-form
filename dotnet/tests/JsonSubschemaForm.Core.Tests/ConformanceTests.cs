using System.Text.Json.Nodes;
using JsonSubschemaForm.Core;
using Xunit;

namespace JsonSubschemaForm.Core.Tests;

/// <summary>
/// The C# side of the shared conformance suite. The identical JSON files are
/// consumed by the TypeScript core's runner; if either engine produces a
/// different projected tree, error set, or submit result for any fixture,
/// CI fails. Fixtures are the spec.
/// </summary>
public class ConformanceTests
{
    public static IEnumerable<object[]> FixtureNames()
    {
        return FixtureLoader.Load().Select(f => new object[] { f.Name });
    }

    [Fact]
    public void TheSharedSuiteLoads()
    {
        var fixtures = FixtureLoader.Load();
        Assert.True(fixtures.Count >= 8, "expected at least 8 fixtures");
        var names = fixtures.Select(f => f.Name).ToList();
        Assert.Equal(names.Count, names.Distinct().Count());
    }

    [Theory]
    [MemberData(nameof(FixtureNames))]
    public void FixtureConformance(string fixtureName)
    {
        var fixture = FixtureLoader.ByName(fixtureName);
        var name = Json.TryGetString(fixture["name"], out var n) ? n : fixtureName;
        var schema = fixture["schema"]!.AsObject();
        var uiSchema = fixture["uiSchema"] as JsonObject;
        var engine = FormEngineFactory.Create(schema, fixture["initialData"], new CreateEngineOptions
        {
            UiSchema = uiSchema,
        });

        var expect = fixture["expect"]!.AsObject();

        // 1. Projected tree after splitting (+ UISchema application).
        var projected = TreeProjection.Project(engine.GetTree());
        Assert.True(Json.DeepEquals(projected, expect["tree"]),
            $"{name}: projected tree mismatch\nactual:   {projected.ToJsonString()}\nexpected: {expect["tree"]?.ToJsonString()}");

        // 2. Steps replay; after each step the full validateAll() error
        //    projection must match, when the fixture pins it.
        var steps = fixture["steps"] as JsonArray;
        var stepErrors = expect["stepErrors"] as JsonArray;
        for (var index = 0; steps is not null && index < steps.Count; index++)
        {
            var step = steps[index]!.AsObject();
            if (step.ContainsKey("op") && Json.TryGetString(step["op"], out var op))
            {
                // Fixture format v2: dedicated array operations (M7).
                var pointer = Json.TryGetString(step["pointer"], out var p) ? p : "";
                var opIndex = ReadInt(step, "index");
                var from = ReadInt(step, "from");
                var to = ReadInt(step, "to");
                switch (op)
                {
                    case "addItem":
                        engine.AddItem(pointer, ReadOptionalInt(step, "index"), step["value"]?.DeepClone());
                        break;
                    case "removeItem":
                        engine.RemoveItem(pointer, opIndex);
                        break;
                    case "moveItem":
                        engine.MoveItem(pointer, from, to);
                        break;
                }
            }
            else
            {
                var pointer = Json.TryGetString(step["change"], out var p) ? p : "";
                engine.Change(pointer, step["value"]?.DeepClone());
            }
            if (stepErrors is not null && index < stepErrors.Count && stepErrors[index] is not null)
            {
                var actual = TreeProjection.ProjectErrors(engine.ValidateAll());
                Assert.True(Json.DeepEquals(actual, stepErrors[index]),
                    $"{name}: errors after step {index}\nactual:   {actual.ToJsonString()}\nexpected: {stepErrors[index]!.ToJsonString()}");
            }
        }

        // 3. Data state after all steps.
        if (expect.ContainsKey("dataAfter"))
        {
            var data = engine.GetData();
            Assert.True(Json.DeepEquals(data, expect["dataAfter"]),
                $"{name}: data after steps\nactual:   {data?.ToJsonString()}\nexpected: {expect["dataAfter"]?.ToJsonString()}");
        }

        // 4. Submit outcome.
        if (expect.ContainsKey("submitResult")
            && expect["submitResult"] is JsonObject submitResult
            && submitResult.TryGetPropertyValue("ok", out var okNode)
            && Json.TryGetBoolean(okNode, out var expectedOk))
        {
            var result = engine.Submit();
            Assert.Equal(expectedOk, result.Ok);
        }
    }

    /// <summary>Reads an optional integer step field; missing or malformed reads as -1 (out of range).</summary>
    private static int ReadInt(JsonObject step, string key)
    {
        return step.TryGetPropertyValue(key, out var node) && node is JsonValue value
            && value.TryGetValue<int>(out var parsed)
            ? parsed
            : -1;
    }

    /// <summary>Reads an optional integer step field; missing or malformed reads as null (append).</summary>
    private static int? ReadOptionalInt(JsonObject step, string key)
    {
        return step.TryGetPropertyValue(key, out var node) && node is JsonValue value
            && value.TryGetValue<int>(out var parsed)
            ? parsed
            : null;
    }
}
