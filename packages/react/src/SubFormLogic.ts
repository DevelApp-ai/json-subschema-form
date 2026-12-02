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
  const { node, value, errors, onChange, operations } = useNodeData(nodeId);

  // UISchema `hidden`: render-only. The node keeps validating and its data
  // keeps flowing through the engine; only the rendering is skipped.
  if (node.ui.hidden === true) return null;

  if (node.kind === "options") {
    const visible = (node.options ?? []).filter((option) => option.ui.hidden !== true);
    const children = visible.map((option) =>
      createElement(SubFormLogic, { key: option.id, nodeId: option.id }),
    );
    // The widget maps node.options against children by index, so it receives
    // a read-only view without the hidden branches.
    const visibleNode = visible.length === (node.options ?? []).length ? node : { ...node, options: visible };
    const widget = widgets.options ?? widgets.group;
    return createElement(widget, { node: visibleNode, value, errors, onChange, children });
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
      operations,
      itemNode: node.itemNode,
      renderItem,
    });
  }

  if (node.kind === "object") {
    const children = node.children
      .filter((child) => child.ui.hidden !== true)
      .map((child) => createElement(SubFormLogic, { key: child.id, nodeId: child.id }));
    return createElement(widgets.group, { node, value, errors, onChange, children });
  }

  const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
  const widget = widgets[widgetName] ?? widgets.text;
  return createElement(widget, { node, value, errors, onChange });
});

export { defaultItemValue };
