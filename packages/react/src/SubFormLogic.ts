import { createElement, memo } from "react";
import type { ReactNode } from "react";
import { useNodeData, useFormContext } from "./context.ts";
import { defaultItemValue } from "./RenderObjects.ts";

/**
 * Renders one subschema node: subscribes per node (via useNodeData), then
 * delegates entirely to the RenderObject registry. Structural nodes pass
 * pre-rendered SubFormLogic children; leaf nodes pass the data slice.
 * Contains no schema parsing, validation, or data mutation.
 */
export const SubFormLogic = memo(function SubFormLogic({ nodeId }: { nodeId: string }): ReactNode {
  const { widgets } = useFormContext();
  const { node, value, errors, onChange } = useNodeData(nodeId);

  if (node.kind === "options") {
    const children = (node.options ?? []).map((option) =>
      createElement(SubFormLogic, { key: option.id, nodeId: option.id }),
    );
    const widget = widgets.options ?? widgets.group;
    return createElement(widget, { node, value, errors, onChange, children });
  }

  if (node.kind === "array") {
    const items = Array.isArray(value) ? (value as unknown[]) : [];
    const renderItem = (index: number) => {
      const itemNode = node.itemNode;
      if (itemNode === undefined || itemNode.ui.kind !== "field") return null;
      const widgetName = itemNode.ui.widget;
      const widget = widgets[widgetName] ?? widgets.text;
      const itemPointer = `${node.pointer}/${index}`;
      return createElement(widget, {
        node: itemNode,
        value: items[index],
        errors: errors.filter((error) => error.pointer === itemPointer),
        onChange: (itemValue: unknown) => {
          const next = [...items];
          next[index] = itemValue;
          onChange(next);
        },
      });
    };
    return createElement(widgets.array, {
      node,
      value,
      errors,
      onChange,
      itemNode: node.itemNode,
      renderItem,
    });
  }

  if (node.kind === "object") {
    const children = node.children.map((child) =>
      createElement(SubFormLogic, { key: child.id, nodeId: child.id }),
    );
    return createElement(widgets.group, { node, value, errors, onChange, children });
  }

  const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
  const widget = widgets[widgetName] ?? widgets.text;
  return createElement(widget, { node, value, errors, onChange });
});

export { defaultItemValue };
