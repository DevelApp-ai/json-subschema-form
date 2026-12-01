using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Blazor.Tests;

/// <summary>
/// Loads the shared conformance fixtures (the same JSON files the TypeScript
/// suite and the C# core runner replay) from the copy placed next to the
/// test assembly.
/// </summary>
public static class FixtureLoader
{
    public static IReadOnlyList<(string Name, JsonObject Document)> Load()
    {
        var dir = Path.Combine(AppContext.BaseDirectory, "fixtures");
        return Directory.GetFiles(dir, "*.json")
            .Order()
            .Select(path => (Path.GetFileName(path), JsonNode.Parse(File.ReadAllText(path))!.AsObject()))
            .ToList();
    }

    public static JsonObject ByName(string name)
    {
        return Load().First(f => f.Name == name).Document;
    }
}
