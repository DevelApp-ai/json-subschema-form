import { h, type VNode } from "vue";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";
import type { RenderObject, RenderObjectProps, RenderObjectRegistry } from "./types.ts";
import { renderObjectPropNames } from "./types.ts";

/**
 * Default RenderObjects: unstyled, semantic markup, the same jsf-* classes
 * as the React adapter. Consumers style the jsf-* classes or replace
 * widgets entirely via FormLogic's `widgets` prop.
 */

function labelText(node: SubschemaNode): string {
  return node.label ?? node.pointer;
}

/** UISchema extras (all optional, all render-only). */
interface UiExtras {
  placeholder?: string;
  help?: string;
  classNames?: string;
}

/** UISchema extras; every UINode variant carries these optionally. */
function fieldUi(node: SubschemaNode): UiExtras {
  return node.ui;
}

/** Vue class arrays merge the adapter class with UISchema classNames. */
function widgetClass(base: string, ui: UiExtras): unknown {
  return ui.classNames === undefined ? base : [base, ui.classNames];
}

function helpVNode(ui: UiExtras): VNode | null {
  return ui.help === undefined ? null : h("p", { class: "jsf-help" }, ui.help);
}

function errorsList(errors: ValidationError[]): VNode[] {
  if (errors.length === 0) return [];
  return [
    h(
      "ul",
      { class: "jsf-errors" },
      errors.map((error) =>
        h(
          "li",
          { key: `${error.pointer}:${error.keyword}:${error.scope}`, class: `jsf-error jsf-error-${error.scope}` },
          `${error.message}`,
        ),
      ),
    ),
  ];
}

/** Declares the shared prop list so widget props never leak as DOM attrs. */
function widget(render: (props: RenderObjectProps) => VNode): RenderObject {
  const component = render as RenderObject;
  component.props = [...renderObjectPropNames];
  return component;
}

export const TextField: RenderObject = widget(({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  return h("label", { class: widgetClass("jsf-field", ui) }, [
    h("span", { class: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    h("input", {
      class: "jsf-input",
      type: "text",
      placeholder: ui.placeholder,
      value: typeof value === "string" ? value : "",
      onInput: (event: Event) => onChange((event.target as HTMLInputElement).value),
    }),
    helpVNode(ui),
    ...errorsList(errors),
  ]);
});

export const NumberField: RenderObject = widget(({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  return h("label", { class: widgetClass("jsf-field", ui) }, [
    h("span", { class: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    h("input", {
      class: "jsf-input",
      type: "number",
      placeholder: ui.placeholder,
      value: typeof value === "number" ? String(value) : "",
      onInput: (event: Event) => {
        const raw = (event.target as HTMLInputElement).value;
        onChange(raw === "" ? undefined : Number(raw));
      },
    }),
    helpVNode(ui),
    ...errorsList(errors),
  ]);
});

export const CheckboxField: RenderObject = widget(({ node, value, errors, onChange }) =>
  h("label", { class: widgetClass("jsf-field jsf-field-boolean", fieldUi(node)) }, [
    h("input", {
      class: "jsf-input",
      type: "checkbox",
      checked: value === true,
      onChange: (event: Event) => onChange((event.target as HTMLInputElement).checked),
    }),
    h("span", { class: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    ...errorsList(errors),
  ]),
);

export const SelectField: RenderObject = widget(({ node, value, errors, onChange }) => {
  const options = Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : [];
  const ui = fieldUi(node);
  return h("label", { class: widgetClass("jsf-field", ui) }, [
    h("span", { class: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    h(
      "select",
      {
        class: "jsf-input",
        value: typeof value === "string" ? value : "",
        onChange: (event: Event) => onChange((event.target as HTMLSelectElement).value),
      },
      [
        h("option", { value: "" }, ""),
        ...options.map((option) => h("option", { value: String(option) }, String(option))),
      ],
    ),
    helpVNode(ui),
    ...errorsList(errors),
  ]);
});

export const GroupField: RenderObject = widget(({ node, children, errors }) =>
  h("fieldset", { class: widgetClass("jsf-group", fieldUi(node)) }, [
    ...(node.label !== undefined ? [h("legend", { class: "jsf-legend" }, node.label)] : []),
    ...(children ?? []),
    ...errorsList(errors),
  ]),
);

export const OptionsField: RenderObject = widget(({ node, children, errors }) =>
  h("fieldset", { class: widgetClass("jsf-options", fieldUi(node)) }, [
    ...(node.label !== undefined ? [h("legend", { class: "jsf-legend" }, node.label)] : []),
    h("p", { class: "jsf-hint" }, "Fill in the branch that applies."),
    ...(node.options ?? []).map((option, index) =>
      h("div", { key: option.id, class: "jsf-branch" }, [
        h("h4", { class: "jsf-branch-title" }, option.label ?? `Option ${index + 1}`),
        children?.[index] ?? null,
      ]),
    ),
    ...errorsList(errors),
  ]),
);

/** Default value used when the Add button appends an item. */
export function defaultItemValue(item: SubschemaNode | undefined): unknown {
  const kind = item?.kind ?? "any";
  switch (kind) {
    case "string":
      return "";
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return false;
    case "object":
      return {};
    case "array":
      return [];
    default:
      return "";
  }
}

export const ArrayField: RenderObject = widget(({ node, value, errors, onChange, operations, renderItem }) => {
  const items = Array.isArray(value) ? (value as unknown[]) : [];
  const ops = operations;
  return h("fieldset", { class: widgetClass("jsf-array", fieldUi(node)) }, [
    ...(node.label !== undefined
      ? [h("legend", { class: "jsf-legend" }, `${node.label} (${items.length})`)]
      : []),
    ...items.map((_, index) =>
      h("div", { key: index, class: "jsf-item" }, [
        renderItem ? renderItem(index) : null,
        h("div", { class: "jsf-item-controls" }, [
          h(
            "button",
            {
              type: "button",
              class: "jsf-move-up",
              disabled: index === 0,
              onClick: () => ops?.moveItem(index, index - 1),
            },
            "Move up",
          ),
          h(
            "button",
            {
              type: "button",
              class: "jsf-move-down",
              disabled: index === items.length - 1,
              onClick: () => ops?.moveItem(index, index + 1),
            },
            "Move down",
          ),
          h(
            "button",
            {
              type: "button",
              class: "jsf-remove",
              onClick: () => ops?.removeItem(index),
            },
            "Remove",
          ),
        ]),
      ]),
    ),
    h(
      "button",
      {
        type: "button",
        class: "jsf-add",
        onClick: () =>
          ops !== undefined
            ? ops.addItem()
            : onChange([...items, defaultItemValue(node.itemNode)]),
      },
      "Add item",
    ),
    ...errorsList(errors),
  ]);
});

export const DefaultRenderObjects: RenderObjectRegistry = {
  text: TextField,
  number: NumberField,
  checkbox: CheckboxField,
  select: SelectField,
  group: GroupField,
  options: OptionsField,
  array: ArrayField,
};
