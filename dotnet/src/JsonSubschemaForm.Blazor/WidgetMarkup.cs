using JsonSubschemaForm.Core;

namespace JsonSubschemaForm.Blazor;

/// <summary>Shared markup helpers for the default widgets (label, class merge, scope class).</summary>
public static class WidgetMarkup
{
    /// <summary>Label with the React adapter's fallback: node label, else pointer.</summary>
    public static string LabelText(SubschemaNode node)
    {
        return node.Label ?? node.Pointer;
    }

    public static string RequiredSuffix(SubschemaNode node)
    {
        return node.Required ? " *" : "";
    }

    /// <summary>Merges the adapter class with UISchema classNames.</summary>
    public static string FieldClass(string @base, UiNode ui)
    {
        return ui.ClassNames is null ? @base : $"{@base} {ui.ClassNames}";
    }

    public static string ScopeClass(ValidationScope scope)
    {
        return "jsf-error-" + scope.ToString().ToLowerInvariant();
    }
}
