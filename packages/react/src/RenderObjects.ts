import { createElement } from "react";
import type { ReactNode } from "react";
import type { RenderObject, RenderObjectProps } from "./types.ts";

/**
 * Default RenderObjects: unstyled, semantic markup. Consumers style the
 * jsf-* classes or replace widgets entirely via FormLogic's `widgets` prop
 * (the M3 resolution of D0 decision #1).
 */

function labelText(node: RenderObjectProps["node"]): string {
  return node.label ?? node.pointer;
}

function errorsList(errors: RenderObjectProps["errors"]): ReactNode[] {
  if (errors.length === 0) return [];
  return [
    createElement(
      "ul",
      { key: "errors", className: "jsf-errors" },
      errors.map((error, index) =>
        createElement(
          "li",
          { key: index, className: `jsf-error jsf-error-${error.scope}` },
          `${error.message}`,
        ),
      ),
    ),
  ];
}

export const TextField: RenderObject = ({ node, value, errors, onChange }) =>
  createElement(
    "label",
    { className: "jsf-field" },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("input", {
      className: "jsf-input",
      type: "text",
      value: typeof value === "string" ? value : "",
      onChange: (event) => onChange((event.target as HTMLInputElement).value),
    }),
    ...errorsList(errors),
  );

export const NumberField: RenderObject = ({ node, value, errors, onChange }) =>
  createElement(
    "label",
    { className: "jsf-field" },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("input", {
      className: "jsf-input",
      type: "number",
      value: typeof value === "number" ? String(value) : "",
      onChange: (event) => {
        const raw = (event.target as HTMLInputElement).value;
        onChange(raw === "" ? undefined : Number(raw));
      },
    }),
    ...errorsList(errors),
  );

export const CheckboxField: RenderObject = ({ node, value, errors, onChange }) =>
  createElement(
    "label",
    { className: "jsf-field jsf-field-boolean" },
    createElement("input", {
      className: "jsf-input",
      type: "checkbox",
      checked: value === true,
      onChange: (event) => onChange((event.target as HTMLInputElement).checked),
    }),
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    ...errorsList(errors),
  );

export const SelectField: RenderObject = ({ node, value, errors, onChange }) => {
  const options = Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : [];
  return createElement(
    "label",
    { className: "jsf-field" },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement(
      "select",
      {
        className: "jsf-input",
        value: typeof value === "string" ? value : "",
        onChange: (event) => onChange((event.target as HTMLSelectElement).value),
      },
      createElement("option", { key: "", value: "" }, ""),
      options.map((option) =>
        createElement("option", { key: String(option), value: String(option) }, String(option)),
      ),
    ),
    ...errorsList(errors),
  );
};

export const GroupField: RenderObject = ({ node, children, errors }) =>
  createElement(
    "fieldset",
    { className: "jsf-group" },
    node.label !== undefined
      ? createElement("legend", { className: "jsf-legend" }, node.label)
      : null,
    ...(children ?? []),
    ...errorsList(errors),
  );

export const OptionsField: RenderObject = ({ node, children, errors }) =>
  createElement(
    "fieldset",
    { className: "jsf-options" },
    node.label !== undefined
      ? createElement("legend", { className: "jsf-legend" }, node.label)
      : null,
    createElement("p", { className: "jsf-hint" }, "Fill in the branch that applies."),
    (node.options ?? []).map((option, index) =>
      createElement(
        "div",
        { key: option.id, className: "jsf-branch" },
        createElement("h4", { className: "jsf-branch-title" }, option.label ?? `Option ${index + 1}`),
        children?.[index] ?? null,
      ),
    ),
    ...errorsList(errors),
  );

/** Default value used when the Add button appends an item. */
export function defaultItemValue(item: RenderObjectProps["itemNode"]): unknown {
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

export const ArrayField: RenderObject = ({ node, value, errors, onChange, renderItem }) => {
  const items = Array.isArray(value) ? (value as unknown[]) : [];
  return createElement(
    "fieldset",
    { className: "jsf-array" },
    node.label !== undefined
      ? createElement("legend", { className: "jsf-legend" }, `${node.label} (${items.length})`)
      : null,
    ...items.map((_, index) =>
      createElement(
        "div",
        { key: index, className: "jsf-item" },
        renderItem ? renderItem(index) : null,
      ),
    ),
    createElement(
      "button",
      {
        type: "button",
        className: "jsf-add",
        onClick: () => onChange([...items, defaultItemValue(node.itemNode)]),
      },
      "Add item",
    ),
    ...errorsList(errors),
  );
};

export const DefaultRenderObjects: Record<string, RenderObject> = {
  text: TextField,
  number: NumberField,
  checkbox: CheckboxField,
  select: SelectField,
  group: GroupField,
  options: OptionsField,
  array: ArrayField,
};
