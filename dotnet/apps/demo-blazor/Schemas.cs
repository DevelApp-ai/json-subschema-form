using System.Text.Json.Nodes;

namespace DemoBlazor;

/// <summary>
/// The same five scenarios as the React demo: fixtures 001 (flat object with
/// required lifting and an enum select), 010 (if/then cross-node rule), 012
/// (anyOf options node), and the two UISchema showcases (rule vocabulary;
/// hidden + order). The engine drives them exactly like the fixture replay
/// tests do; this app only renders and submits.
/// </summary>
public static class Schemas
{
    public static JsonObject Person { get; } = Parse("""
        {
          "type": "object",
          "title": "Person",
          "properties": {
            "name": { "type": "string", "title": "Name" },
            "age": { "type": "integer", "minimum": 0 },
            "role": { "enum": ["admin", "user"], "title": "Role" }
          },
          "required": ["name"]
        }
        """);

    public static JsonObject PersonData { get; } = Parse("""{ "name": "Lars" }""");

    public static JsonObject Account { get; } = Parse("""
        {
          "type": "object",
          "title": "Account",
          "properties": {
            "country": { "type": "string" },
            "region": { "type": "string" }
          },
          "if": { "properties": { "country": { "const": "US" } } },
          "then": { "required": ["region"] }
        }
        """);

    public static JsonObject Checkout { get; } = Parse("""
        {
          "type": "object",
          "title": "Checkout",
          "properties": {
            "payment": {
              "title": "Payment",
              "anyOf": [
                {
                  "type": "object",
                  "title": "Card",
                  "properties": { "cardNumber": { "type": "string" } },
                  "required": ["cardNumber"]
                },
                { "type": "string", "title": "PayPal email" }
              ]
            }
          }
        }
        """);

    public static JsonObject Profile { get; } = Parse("""
        {
          "type": "object",
          "title": "Profile",
          "properties": {
            "fullName": { "type": "string", "title": "Full name" },
            "age": { "type": "integer", "minimum": 0 },
            "role": { "enum": ["admin", "user"], "title": "Role" }
          },
          "required": ["fullName"]
        }
        """);

    public static JsonObject ProfileUi { get; } = Parse("""
        {
          "/role": { "widget": "text", "label": "Role (free text)" },
          "/age": {
            "label": "Your age",
            "placeholder": "e.g. 42",
            "help": "UISchema changes widgets and labels; validation still expects an integer.",
            "classNames": "profile-age"
          }
        }
        """);

    public static JsonObject Address { get; } = Parse("""
        {
          "type": "object",
          "title": "Address",
          "properties": {
            "street": { "type": "string", "title": "Street" },
            "city": { "type": "string", "title": "City" },
            "zip": { "type": "string", "title": "Zip" },
            "countryCode": { "type": "string", "title": "Country code" }
          },
          "required": ["countryCode"]
        }
        """);

    public static JsonObject AddressUi { get; } = Parse("""
        {
          "/zip": { "order": -1 },
          "/countryCode": { "hidden": true }
        }
        """);

    public static JsonObject AddressData { get; } = Parse("""{ "countryCode": "DK" }""");

    /// <summary>Stable empty document so JsfForm's identity memoization holds across renders.</summary>
    public static JsonObject Empty { get; } = new();

    private static JsonObject Parse(string json)
    {
        return JsonNode.Parse(json)!.AsObject();
    }
}
