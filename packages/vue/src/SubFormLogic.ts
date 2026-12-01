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
    const { node, value, errors, onChange } = useNodeData(nodeIdProps.nodeId);

    return (): VNode => {
      if (node.kind === "options") {
        const children = (node.options ?? []).map((option) =>
          h(SubFormLogic, { key: option.id, nodeId: option.id }),
        );
        const widget = widgets.options ?? widgets.group;
        return h(widget, { node, value: value.value, errors: errors.value, onChange, children });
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
          itemNode: node.itemNode,
          renderItem,
        });
      }

      if (node.kind === "object") {
        const children = node.children.map((child) =>
          h(SubFormLogic, { key: child.id, nodeId: child.id }),
        );
        return h(widgets.group, { node, value: value.value, errors: errors.value, onChange, children });
      }

      const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
      const widget = widgets[widgetName] ?? widgets.text;
      return h(widget, { node, value: value.value, errors: errors.value, onChange });
    };
  },
});

export { defaultItemValue };
