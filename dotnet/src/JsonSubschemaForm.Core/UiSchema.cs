using System.Text.Json.Nodes;

namespace JsonSubschemaForm.Core;

/// <summary>
/// Applies UISchema rules to a split tree, in one pass, at split time.
/// Keys are node ids (JSON Pointer, "#i" suffix for anyOf/oneOf branches,
/// "" for the root). Rules are render-only: they refine UINodes and node
/// labels and reorder group children, but never touch schemas, data, or
/// validation. Raw JSON is coerced, never trusted: malformed entries and
/// unknown keys are ignored, so a future vocabulary cannot break older cores.
/// </summary>
public static class UiSchema
{
    /// <summary>Coerces one raw UISchema entry into a typed rule; anything else becomes Empty.</summary>
    public static UiRule CoerceUiRule(JsonNode? entry)
    {
        if (entry is not JsonObject source)
        {
            return UiRule.Empty;
        }
        var rule = new UiRule();
        if (source.TryGetPropertyValue("widget", out var widget) && Json.TryGetString(widget, out var widgetText))
        {
            rule.Widget = widgetText;
        }
        if (source.TryGetPropertyValue("label", out var label) && Json.TryGetString(label, out var labelText))
        {
            rule.Label = labelText;
        }
        if (source.TryGetPropertyValue("hidden", out var hidden) && Json.IsTrue(hidden))
        {
            rule.Hidden = true;
        }
        if (source.TryGetPropertyValue("order", out var order)
            && Json.TryGetNumber(order, out var orderValue)
            && !double.IsNaN(orderValue) && !double.IsInfinity(orderValue))
        {
            rule.Order = orderValue;
        }
        if (source.TryGetPropertyValue("placeholder", out var placeholder) && Json.TryGetString(placeholder, out var placeholderText))
        {
            rule.Placeholder = placeholderText;
        }
        if (source.TryGetPropertyValue("help", out var help) && Json.TryGetString(help, out var helpText))
        {
            rule.Help = helpText;
        }
        if (source.TryGetPropertyValue("classNames", out var classNames) && Json.TryGetString(classNames, out var classNamesText))
        {
            rule.ClassNames = classNamesText;
        }
        return rule;
    }

    /// <summary>
    /// Mutates the tree in place. Parent UINodes share their children's UiNode
    /// objects, so in-place refinement keeps the ui view and the node view in
    /// sync; only reordering rebuilds the parent's ui children list.
    /// </summary>
    public static void Apply(SubschemaNode tree, JsonObject? uiSchema)
    {
        if (uiSchema is null)
        {
            return;
        }

        Walk(tree);

        double OrderOf(SubschemaNode node)
        {
            var order = CoerceUiRule(uiSchema[node.Id]).Order;
            return order ?? 0;
        }

        void Walk(SubschemaNode node)
        {
            ApplyRule(node, CoerceUiRule(uiSchema[node.Id]));

            foreach (var child in node.Children)
            {
                Walk(child);
            }
            if (node.Options is not null)
            {
                foreach (var option in node.Options)
                {
                    Walk(option);
                }
            }
            if (node.ItemNode is not null)
            {
                Walk(node.ItemNode);
            }

            // Stable sort by order weight; ties keep schema order. The
            // parent's ui children share UiNode objects, so the list is
            // rebuilt to match the new node order.
            if (node.Children.Count > 1)
            {
                var sorted = node.Children.OrderBy(OrderOf).ToList();
                var changed = false;
                for (var i = 0; i < sorted.Count; i++)
                {
                    if (!ReferenceEquals(sorted[i], node.Children[i]))
                    {
                        changed = true;
                        break;
                    }
                }
                if (changed)
                {
                    node.Children.Clear();
                    node.Children.AddRange(sorted);
                    if (node.Ui.Kind == "group")
                    {
                        node.Ui.Children = sorted.Select(child => child.Ui).ToList();
                    }
                }
            }
        }
    }

    private static void ApplyRule(SubschemaNode node, UiRule rule)
    {
        if (rule.Label is not null)
        {
            node.Label = rule.Label;
            node.Ui.Label = rule.Label;
        }
        if (rule.Hidden == true)
        {
            node.Ui.Hidden = true;
        }
        if (rule.ClassNames is not null)
        {
            node.Ui.ClassNames = rule.ClassNames;
        }
        if (node.Ui.Kind == "field")
        {
            if (rule.Widget is not null)
            {
                node.Ui.Widget = rule.Widget;
            }
            if (rule.Placeholder is not null)
            {
                node.Ui.Placeholder = rule.Placeholder;
            }
            if (rule.Help is not null)
            {
                node.Ui.Help = rule.Help;
            }
        }
    }
}
