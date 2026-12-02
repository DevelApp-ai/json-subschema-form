import { defineComponent, h, type VNode } from "vue";
import { useFormContext, useNodeData } from "./context.ts";
import { defaultItemValue } from "./RenderObjects.ts";

/**
 * Renders one subschema node: binds per node (via useNodeData), then
 * delegates entirely to the RenderObject registry. Structural nodes pass
 * pre-rendered SubFormLogic vnodes; leaf nodes pass the data slice.
 * Contains no schema parsing, validation, or data mutation.
 */
export const SubFormLogic = defineComponent({
  name: "SubFormLogic",
  props: {
    nodeId: { type: String, required: true },
  },
  setup(nodeIdProps) {
    const { widgets } = useFormContext();
    const { node, value, errors, onChange, operations } = useNodeData(nodeIdProps.nodeId);

    return (): VNode | null => {
      // UISchema `hidden`: render-only. The node keeps validating and its
      // data keeps flowing through the engine; only the rendering is skipped.
      if (node.ui.hidden === true) return null;

      if (node.kind === "options") {
        const visible = (node.options ?? []).filter((option) => option.ui.hidden !== true);
        const children = visible.map((option) =>
          h(SubFormLogic, { key: option.id, nodeId: option.id }),
        );
        // The widget maps node.options against children by index, so it
        // receives a read-only view without the hidden branches.
        const visibleNode =
          visible.length === (node.options ?? []).length ? node : { ...node, options: visible };
        const widget = widgets.options ?? widgets.group;
        return h(widget, {
          node: visibleNode,
          value: value.value,
          errors: errors.value,
          onChange,
          children,
        });
      }

      if (node.kind === "array") {
        const items = Array.isArray(value.value) ? (value.value as unknown[]) : [];
        const renderItem = (index: number): VNode | null => {
          const itemNode = node.itemNode;
          if (itemNode === undefined || itemNode.ui.kind !== "field") return null;
          const widgetName = itemNode.ui.widget;
          const widget = widgets[widgetName] ?? widgets.text;
          const itemPointer = `${node.pointer}/${index}`;
          return h(widget, {
            node: itemNode,
            value: items[index],
            errors: errors.value.filter((error) => error.pointer === itemPointer),
            onChange: (itemValue: unknown) => {
              const next = [...items];
              next[index] = itemValue;
              onChange(next);
            },
          });
        };
        return h(widgets.array, {
          node,
          value: value.value,
          errors: errors.value,
          onChange,
          operations,
          itemNode: node.itemNode,
          renderItem,
        });
      }

      if (node.kind === "object") {
        const children = node.children
          .filter((child) => child.ui.hidden !== true)
          .map((child) => h(SubFormLogic, { key: child.id, nodeId: child.id }));
        return h(widgets.group, { node, value: value.value, errors: errors.value, onChange, children });
      }

      const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
      const widget = widgets[widgetName] ?? widgets.text;
      return h(widget, { node, value: value.value, errors: errors.value, onChange });
    };
  },
});

export { defaultItemValue };
