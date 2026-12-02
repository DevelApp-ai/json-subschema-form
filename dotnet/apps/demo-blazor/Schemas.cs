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
    public static JsonObject Collection { get; } = Parse("""
        {
          "type": "object",
          "title": "Collection",
          "required": [ "tags" ],
          "properties": {
            "tags": { "type": "array", "items": { "type": "string", "title": "Tag" } },
            "scores": { "type": "array", "items": { "type": "integer", "title": "Score" }, "minItems": 2 }
          }
        }
        """);

    public static JsonObject CollectionData { get; } = Parse("""{ "tags": [ "x" ], "scores": [ 1, 2 ] }""");

    /// <summary>M13: format-derived widget defaults plus radio/range UISchema overrides (fixture 019 shape).</summary>
    public static JsonObject Event { get; } = Parse("""
        {
          "type": "object",
          "title": "Event",
          "properties": {
            "title": { "type": "string", "title": "Title" },
            "description": { "type": "string", "format": "textarea", "title": "Description" },
            "day": { "type": "string", "format": "date", "title": "Day" },
            "startsAt": { "type": "string", "format": "date-time", "title": "Starts at" },
            "at": { "type": "string", "format": "time", "title": "At" },
            "contact": { "type": "string", "format": "email", "title": "Contact" },
            "website": { "type": "string", "format": "uri", "title": "Website" },
            "passcode": { "type": "string", "format": "password", "title": "Passcode" },
            "priority": { "type": "integer", "minimum": 0, "maximum": 10, "title": "Priority" },
            "tier": { "enum": [ "free", "pro" ], "title": "Tier" }
          },
          "required": [ "title", "contact" ]
        }
        """);

    public static JsonObject EventUi { get; } = Parse("""
        {
          "/priority": { "widget": "range", "help": "0 to 10, from the schema bounds." },
          "/tier": { "widget": "radio" }
        }
        """);

    public static JsonObject EventData { get; } = Parse("""{ "title": "Kickoff" }""");

    public static JsonObject Empty { get; } = new();

    private static JsonObject Parse(string json)
    {
        return JsonNode.Parse(json)!.AsObject();
    }
}
