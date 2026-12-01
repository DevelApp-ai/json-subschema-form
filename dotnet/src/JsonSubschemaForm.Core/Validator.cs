using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace JsonSubschemaForm.Core;

/// <summary>Error before routing; the orchestrator adds the owning nodeId.</summary>
public sealed record RawValidationError(
    string Pointer,
    string SchemaPath,
    string Keyword,
    string Message,
    ValidationScope Scope);

/// <summary>Custom validation backend; defaults to <see cref="BuiltInValidator"/>.</summary>
public interface IValidator
{
    IReadOnlyList<RawValidationError> Validate(JsonObject schema, JsonNode? data, string instancePointer);
}

/// <summary>
/// Built-in JSON Schema validator covering the pragmatic subset exercised by
/// the shared conformance fixtures: type, enum, const, required,
/// properties/patternProperties/additionalProperties, min/maxProperties,
/// items/prefixItems, min/maxItems, uniqueItems, minLength/maxLength/pattern,
/// numeric comparisons, multipleOf, allOf/anyOf/oneOf/not, if/then/else,
/// dependentRequired/dependentSchemas.
///
/// Schemas must be $ref-free when they reach the validator: the splitter
/// resolves refs at split time. Errors from composition keywords (allOf,
/// if/then/else, anyOf/oneOf failure, not, dependent*) are scoped Parent;
/// everything applied directly to an instance location is Local.
/// </summary>
public sealed class BuiltInValidator : IValidator
{
    private static readonly ConcurrentDictionary<string, Regex> RegexCache = new();

    public IReadOnlyList<RawValidationError> Validate(JsonObject schema, JsonNode? data, string instancePointer)
    {
        var errors = new List<RawValidationError>();
        Check(schema, data, instancePointer, "", ValidationScope.Local, errors);
        return errors;
    }

    internal static bool IsValid(JsonNode? schema, JsonNode? data, string pointer)
    {
        var scratch = new List<RawValidationError>();
        if (schema is JsonObject obj)
        {
            Check(obj, data, pointer, "", ValidationScope.Local, scratch);
        }
        return scratch.Count == 0;
    }

    internal static void Check(
        JsonNode? schema,
        JsonNode? data,
        string pointer,
        string schemaPath,
        ValidationScope scope,
        List<RawValidationError> errors)
    {
        if (schema is not JsonObject s)
        {
            return;
        }

        // Composition keywords: their sub-errors are parent-scoped because
        // they depend on more than the immediate instance location.
        if (s.TryGetPropertyValue("allOf", out var allOf) && allOf is JsonArray allOfArray)
        {
            for (var index = 0; index < allOfArray.Count; index++)
            {
                Check(allOfArray[index], data, pointer, $"{schemaPath}/allOf/{index}", ValidationScope.Parent, errors);
            }
        }
        if (s.ContainsKey("if") && (s.ContainsKey("then") || s.ContainsKey("else")))
        {
            var holds = IsValid(s["if"], data, pointer);
            var branchKey = holds ? "then" : "else";
            if (s.ContainsKey(branchKey))
            {
                Check(s[branchKey], data, pointer, $"{schemaPath}/{branchKey}", ValidationScope.Parent, errors);
            }
        }
        if (s.TryGetPropertyValue("anyOf", out var anyOf) && anyOf is JsonArray anyOfArray)
        {
            if (!anyOfArray.Any(sub => IsValid(sub, data, pointer)))
            {
                errors.Add(new RawValidationError(
                    pointer, $"{schemaPath}/anyOf", "anyOf", "must match a schema in anyOf", ValidationScope.Parent));
            }
        }
        if (s.TryGetPropertyValue("oneOf", out var oneOf) && oneOf is JsonArray oneOfArray)
        {
            var matches = oneOfArray.Count(sub => IsValid(sub, data, pointer));
            if (matches != 1)
            {
                errors.Add(new RawValidationError(
                    pointer,
                    $"{schemaPath}/oneOf",
                    "oneOf",
                    $"must match exactly one schema in oneOf ({matches} matched)",
                    ValidationScope.Parent));
            }
        }
        if (s.ContainsKey("not") && IsValid(s["not"], data, pointer))
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/not", "not", "must not match the schema in not", ValidationScope.Parent));
        }

        if (s.ContainsKey("const") && !Json.DeepEquals(data, s["const"]))
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/const", "const", "must be equal to the constant", scope));
        }
        if (s.TryGetPropertyValue("enum", out var enumNode) && enumNode is JsonArray enumValues)
        {
            if (!enumValues.Any(value => Json.DeepEquals(data, value)))
            {
                errors.Add(new RawValidationError(
                    pointer, $"{schemaPath}/enum", "enum", "must be equal to one of the allowed values", scope));
            }
        }
        if (s.ContainsKey("type"))
        {
            var types = new List<string>();
            if (Json.TryGetString(s["type"], out var typeText))
            {
                types.Add(typeText);
            }
            else if (s["type"] is JsonArray typeArray)
            {
                foreach (var item in typeArray)
                {
                    if (Json.TryGetString(item, out var t))
                    {
                        types.Add(t);
                    }
                }
            }
            if (types.Count > 0 && !types.Any(type => MatchesType(type, data)))
            {
                errors.Add(new RawValidationError(
                    pointer, $"{schemaPath}/type", "type", $"must be {string.Join(" or ", types)}", scope));
            }
        }

        switch (data)
        {
            case JsonObject obj:
                CheckObject(s, obj, pointer, schemaPath, scope, errors);
                break;
            case JsonArray array:
                CheckArray(s, array, pointer, schemaPath, scope, errors);
                break;
            case JsonValue value when Json.IsString(value):
                Json.TryGetString(value, out var text);
                CheckString(s, text, pointer, schemaPath, scope, errors);
                break;
            case JsonValue value when Json.IsNumber(value):
                Json.TryGetNumber(value, out var number);
                CheckNumber(s, number, pointer, schemaPath, scope, errors);
                break;
        }
    }

    private static void CheckObject(
        JsonObject s,
        JsonObject obj,
        string pointer,
        string schemaPath,
        ValidationScope scope,
        List<RawValidationError> errors)
    {
        if (s.TryGetPropertyValue("required", out var requiredNode) && requiredNode is JsonArray required)
        {
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var nameNode in required)
            {
                if (Json.TryGetString(nameNode, out var name) && seen.Add(name) && !obj.ContainsKey(name))
                {
                    errors.Add(new RawValidationError(
                        ChildPointer(pointer, name),
                        $"{schemaPath}/required",
                        "required",
                        $"required property '{name}' is missing",
                        scope));
                }
            }
        }
        if (s.TryGetPropertyValue("minProperties", out var minProperties) && Json.TryGetNumber(minProperties, out var minPropertiesValue) && obj.Count < minPropertiesValue)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/minProperties", "minProperties", $"must have at least {Format(minPropertiesValue)} properties", scope));
        }
        if (s.TryGetPropertyValue("maxProperties", out var maxProperties) && Json.TryGetNumber(maxProperties, out var maxPropertiesValue) && obj.Count > maxPropertiesValue)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/maxProperties", "maxProperties", $"must have at most {Format(maxPropertiesValue)} properties", scope));
        }

        var properties = s.TryGetPropertyValue("properties", out var propertiesNode) ? propertiesNode as JsonObject : null;
        var patternProperties = s.TryGetPropertyValue("patternProperties", out var patternPropertiesNode)
            ? patternPropertiesNode as JsonObject
            : null;
        var hasAdditionalPropertiesFalse = s.ContainsKey("additionalProperties") && Json.IsFalse(s["additionalProperties"]);
        var additionalPropertiesSchema = s.TryGetPropertyValue("additionalProperties", out var additional)
            ? additional as JsonObject
            : null;

        foreach (var (name, value) in obj)
        {
            var child = ChildPointer(pointer, name);
            if (properties is not null && properties.TryGetPropertyValue(name, out var propertySchema))
            {
                Check(propertySchema, value, child, $"{schemaPath}/properties/{name}", scope, errors);
                continue;
            }
            string? patternMatch = null;
            JsonNode? patternSchema = null;
            if (patternProperties is not null)
            {
                foreach (var (pattern, sub) in patternProperties)
                {
                    if (RegexCache.GetOrAdd(pattern, p => new Regex(p, RegexOptions.Compiled)).IsMatch(name))
                    {
                        patternMatch = pattern;
                        patternSchema = sub;
                        break;
                    }
                }
            }
            if (patternMatch is not null)
            {
                Check(patternSchema, value, child, $"{schemaPath}/patternProperties/{patternMatch}", scope, errors);
            }
            else if (hasAdditionalPropertiesFalse)
            {
                errors.Add(new RawValidationError(
                    child,
                    $"{schemaPath}/additionalProperties",
                    "additionalProperties",
                    $"additional property '{name}' is not allowed",
                    scope));
            }
            else if (additionalPropertiesSchema is not null)
            {
                Check(additionalPropertiesSchema, value, child, $"{schemaPath}/additionalProperties", scope, errors);
            }
        }

        if (s.TryGetPropertyValue("dependentRequired", out var dependentRequired) && dependentRequired is JsonObject dependentRequiredMap)
        {
            foreach (var (property, deps) in dependentRequiredMap)
            {
                if (obj.ContainsKey(property) && deps is JsonArray depArray)
                {
                    foreach (var depNode in depArray)
                    {
                        if (Json.TryGetString(depNode, out var dep) && !obj.ContainsKey(dep))
                        {
                            errors.Add(new RawValidationError(
                                ChildPointer(pointer, dep),
                                $"{schemaPath}/dependentRequired",
                                "dependentRequired",
                                $"property '{dep}' is required when '{property}' is present",
                                ValidationScope.Parent));
                        }
                    }
                }
            }
        }
        if (s.TryGetPropertyValue("dependentSchemas", out var dependentSchemas) && dependentSchemas is JsonObject dependentSchemasMap)
        {
            foreach (var (property, sub) in dependentSchemasMap)
            {
                if (obj.ContainsKey(property) && sub is JsonObject subSchema)
                {
                    Check(subSchema, obj, pointer, $"{schemaPath}/dependentSchemas/{property}", ValidationScope.Parent, errors);
                }
            }
        }
    }

    private static void CheckArray(
        JsonObject s,
        JsonArray arr,
        string pointer,
        string schemaPath,
        ValidationScope scope,
        List<RawValidationError> errors)
    {
        // draft-07 tuple form (items as array) is treated as prefixItems.
        JsonArray? prefix = null;
        JsonNode? items = null;
        if (s.TryGetPropertyValue("prefixItems", out var prefixItems) && prefixItems is JsonArray prefixArray)
        {
            prefix = prefixArray;
        }
        else if (s.TryGetPropertyValue("items", out var itemsNode) && itemsNode is JsonArray itemsArray)
        {
            prefix = itemsArray;
        }
        if (s.TryGetPropertyValue("items", out var itemsForRest) && itemsForRest is not JsonArray)
        {
            items = itemsForRest;
        }
        if (prefix is not null)
        {
            for (var index = 0; index < prefix.Count && index < arr.Count; index++)
            {
                Check(prefix[index], arr[index], $"{pointer}/{index}", $"{schemaPath}/prefixItems/{index}", scope, errors);
            }
        }
        if (items is not null)
        {
            var start = prefix?.Count ?? 0;
            for (var index = start; index < arr.Count; index++)
            {
                Check(items, arr[index], $"{pointer}/{index}", $"{schemaPath}/items", scope, errors);
            }
        }
        if (s.TryGetPropertyValue("minItems", out var minItems) && Json.TryGetNumber(minItems, out var min) && arr.Count < min)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/minItems", "minItems", $"must have at least {Format(min)} items", scope));
        }
        if (s.TryGetPropertyValue("maxItems", out var maxItems) && Json.TryGetNumber(maxItems, out var max) && arr.Count > max)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/maxItems", "maxItems", $"must have at most {Format(max)} items", scope));
        }
        if (Json.IsTrue(s["uniqueItems"]) && !IsUnique(arr))
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/uniqueItems", "uniqueItems", "must contain unique items", scope));
        }
    }

    private static void CheckString(
        JsonObject s,
        string value,
        string pointer,
        string schemaPath,
        ValidationScope scope,
        List<RawValidationError> errors)
    {
        var length = Json.CodePointLength(value);
        if (s.TryGetPropertyValue("minLength", out var minLength) && Json.TryGetNumber(minLength, out var min) && length < min)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/minLength", "minLength", $"must be at least {Format(min)} characters long", scope));
        }
        if (s.TryGetPropertyValue("maxLength", out var maxLength) && Json.TryGetNumber(maxLength, out var max) && length > max)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/maxLength", "maxLength", $"must be at most {Format(max)} characters long", scope));
        }
        if (Json.TryGetString(s["pattern"], out var pattern)
            && !RegexCache.GetOrAdd(pattern, p => new Regex(p, RegexOptions.Compiled)).IsMatch(value))
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/pattern", "pattern", $"must match pattern '{pattern}'", scope));
        }
    }

    private static void CheckNumber(
        JsonObject s,
        double value,
        string pointer,
        string schemaPath,
        ValidationScope scope,
        List<RawValidationError> errors)
    {
        if (s.TryGetPropertyValue("minimum", out var minimum) && Json.TryGetNumber(minimum, out var min) && value < min)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/minimum", "minimum", $"must be >= {Format(min)}", scope));
        }
        if (s.TryGetPropertyValue("maximum", out var maximum) && Json.TryGetNumber(maximum, out var max) && value > max)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/maximum", "maximum", $"must be <= {Format(max)}", scope));
        }
        if (s.TryGetPropertyValue("exclusiveMinimum", out var exclusiveMinimum) && Json.TryGetNumber(exclusiveMinimum, out var exclMin) && value <= exclMin)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/exclusiveMinimum", "exclusiveMinimum", $"must be > {Format(exclMin)}", scope));
        }
        if (s.TryGetPropertyValue("exclusiveMaximum", out var exclusiveMaximum) && Json.TryGetNumber(exclusiveMaximum, out var exclMax) && value >= exclMax)
        {
            errors.Add(new RawValidationError(
                pointer, $"{schemaPath}/exclusiveMaximum", "exclusiveMaximum", $"must be < {Format(exclMax)}", scope));
        }
        if (s.TryGetPropertyValue("multipleOf", out var multipleOf) && Json.TryGetNumber(multipleOf, out var multiple) && multiple > 0)
        {
            var quotient = value / multiple;
            var rounded = Math.Round(quotient, MidpointRounding.AwayFromZero);
            if (Math.Abs(quotient - rounded) > 1e-9)
            {
                errors.Add(new RawValidationError(
                    pointer, $"{schemaPath}/multipleOf", "multipleOf", $"must be a multiple of {Format(multiple)}", scope));
            }
        }
    }

    /// <summary>Formats numbers like the TS template literals (integers without a decimal point).</summary>
    private static string Format(double value)
    {
        return value == Math.Floor(value)
            ? ((long)value).ToString(System.Globalization.CultureInfo.InvariantCulture)
            : value.ToString(System.Globalization.CultureInfo.InvariantCulture);
    }

    internal static string ChildPointer(string pointer, string token)
    {
        return pointer == "" ? $"/{Pointer.EscapeToken(token)}" : $"{pointer}/{Pointer.EscapeToken(token)}";
    }

    private static bool MatchesType(string type, JsonNode? data)
    {
        switch (type)
        {
            case "null":
                return data is null;
            case "boolean":
                return data is JsonValue v1 && v1.TryGetValue<bool>(out _);
            case "object":
                return data is JsonObject;
            case "array":
                return data is JsonArray;
            case "number":
                return Json.IsNumber(data);
            case "integer":
                return Json.TryGetNumber(data, out var n) && double.IsInteger(n);
            case "string":
                return Json.IsString(data);
            default:
                return false;
        }
    }

    private static bool IsUnique(JsonArray arr)
    {
        for (var i = 0; i < arr.Count; i++)
        {
            for (var j = i + 1; j < arr.Count; j++)
            {
                if (Json.DeepEquals(arr[i], arr[j]))
                {
                    return false;
                }
            }
        }
        return true;
    }
}
