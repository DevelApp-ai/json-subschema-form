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

/** UISchema extras for field nodes (all optional, all render-only). */
interface FieldUi {
  placeholder?: string;
  help?: string;
  classNames?: string;
}

function fieldUi(node: RenderObjectProps["node"]): FieldUi {
  return node.ui.kind === "field" ? node.ui : {};
}

/** Merges the adapter class with UISchema classNames. */
function fieldClass(base: string, ui: FieldUi): string {
  return ui.classNames === undefined ? base : `${base} ${ui.classNames}`;
}

function helpNode(ui: FieldUi): ReactNode {
  return ui.help === undefined ? null : createElement("p", { className: "jsf-help" }, ui.help);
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

export const TextField: RenderObject = ({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  return createElement(
    "label",
    { className: fieldClass("jsf-field", ui) },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("input", {
      className: "jsf-input",
      type: "text",
      placeholder: ui.placeholder,
      value: typeof value === "string" ? value : "",
      onChange: (event) => onChange((event.target as HTMLInputElement).value),
    }),
    helpNode(ui),
    ...errorsList(errors),
  );
};

export const NumberField: RenderObject = ({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  return createElement(
    "label",
    { className: fieldClass("jsf-field", ui) },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("input", {
      className: "jsf-input",
      type: "number",
      placeholder: ui.placeholder,
      value: typeof value === "number" ? String(value) : "",
      onChange: (event) => {
        const raw = (event.target as HTMLInputElement).value;
        onChange(raw === "" ? undefined : Number(raw));
      },
    }),
    helpNode(ui),
    ...errorsList(errors),
  );
};

export const CheckboxField: RenderObject = ({ node, value, errors, onChange }) =>
  createElement(
    "label",
    { className: fieldClass("jsf-field jsf-field-boolean", fieldUi(node)) },
    createElement("input", {
      className: "jsf-input",
      type: "checkbox",
      checked: value === true,
      onChange: (event) => onChange((event.target as HTMLInputElement).checked),
    }),
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    ...errorsList(errors),
  );

/**
 * M13 typed string widgets: the same field markup as TextField with a
 * different input type. datetime maps to the HTML datetime-local input.
 */
function stringInputWidget(inputType: string): RenderObject {
  return ({ node, value, errors, onChange }) => {
    const ui = fieldUi(node);
    return createElement(
      "label",
      { className: fieldClass("jsf-field", ui) },
      createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
      createElement("input", {
        className: "jsf-input",
        type: inputType,
        placeholder: ui.placeholder,
        value: typeof value === "string" ? value : "",
        onChange: (event) => onChange((event.target as HTMLInputElement).value),
      }),
      helpNode(ui),
      ...errorsList(errors),
    );
  };
}

export const DateField: RenderObject = stringInputWidget("date");
export const DateTimeField: RenderObject = stringInputWidget("datetime-local");
export const TimeField: RenderObject = stringInputWidget("time");
export const EmailField: RenderObject = stringInputWidget("email");
export const UrlField: RenderObject = stringInputWidget("url");
export const PasswordField: RenderObject = stringInputWidget("password");

/** Multiline strings (format: "textarea"); a plain textarea, not an input. */
export const TextareaField: RenderObject = ({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  return createElement(
    "label",
    { className: fieldClass("jsf-field", ui) },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("textarea", {
      className: "jsf-input",
      rows: 3,
      placeholder: ui.placeholder,
      value: typeof value === "string" ? value : "",
      onChange: (event) => onChange((event.target as HTMLTextAreaElement).value),
    }),
    helpNode(ui),
    ...errorsList(errors),
  );
};

/** Radio group over the schema enum (UISchema override; enum defaults to select). */
export const RadioField: RenderObject = ({ node, value, errors, onChange }) => {
  const options = Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : [];
  const ui = fieldUi(node);
  return createElement(
    "fieldset",
    { className: fieldClass("jsf-field jsf-field-radio", ui) },
    createElement("legend", { className: "jsf-legend" }, labelText(node) + (node.required ? " *" : "")),
    createElement(
      "div",
      { className: "jsf-radios" },
      options.map((option) => {
        const text = String(option);
        return createElement(
          "label",
          { key: text, className: "jsf-radio-option" },
          createElement("input", {
            className: "jsf-input",
            type: "radio",
            name: node.id,
            value: text,
            checked: value === text,
            onChange: () => onChange(text),
          }),
          createElement("span", null, text),
        );
      }),
    ),
    helpNode(ui),
    ...errorsList(errors),
  );
};

/** Number slider (UISchema override); bounds come from minimum/maximum/multipleOf. */
export const RangeField: RenderObject = ({ node, value, errors, onChange }) => {
  const ui = fieldUi(node);
  const schema = node.schema as { minimum?: number; maximum?: number; multipleOf?: number };
  return createElement(
    "label",
    { className: fieldClass("jsf-field", ui) },
    createElement("span", { className: "jsf-label" }, labelText(node) + (node.required ? " *" : "")),
    createElement("input", {
      className: "jsf-input",
      type: "range",
      min: typeof schema.minimum === "number" ? schema.minimum : undefined,
      max: typeof schema.maximum === "number" ? schema.maximum : undefined,
      step: typeof schema.multipleOf === "number" ? schema.multipleOf : undefined,
      value: typeof value === "number" ? String(value) : "",
      onChange: (event) => {
        const raw = (event.target as HTMLInputElement).value;
        onChange(raw === "" ? undefined : Number(raw));
      },
    }),
    helpNode(ui),
    ...errorsList(errors),
  );
};

export const SelectField: RenderObject = ({ node, value, errors, onChange }) => {
  const options = Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : [];
  const ui = fieldUi(node);
  return createElement(
    "label",
    { className: fieldClass("jsf-field", ui) },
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
    helpNode(ui),
    ...errorsList(errors),
  );
};

export const GroupField: RenderObject = ({ node, children, errors }) =>
  createElement(
    "fieldset",
    { className: fieldClass("jsf-group", node.ui) },
    node.label !== undefined
      ? createElement("legend", { className: "jsf-legend" }, node.label)
      : null,
    ...(children ?? []),
    ...errorsList(errors),
  );

export const OptionsField: RenderObject = ({ node, children, errors }) =>
  createElement(
    "fieldset",
    { className: fieldClass("jsf-options", node.ui) },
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

export const ArrayField: RenderObject = ({ node, value, errors, onChange, operations, renderItem }) => {
  const items = Array.isArray(value) ? (value as unknown[]) : [];
  const ops = operations;
  return createElement(
    "fieldset",
    { className: fieldClass("jsf-array", node.ui) },
    node.label !== undefined
      ? createElement("legend", { className: "jsf-legend" }, `${node.label} (${items.length})`)
      : null,
    ...items.map((_, index) =>
      createElement(
        "div",
        { key: index, className: "jsf-item" },
        renderItem ? renderItem(index) : null,
        createElement(
          "div",
          { className: "jsf-item-controls" },
          createElement(
            "button",
            {
              type: "button",
              className: "jsf-move-up",
              disabled: index === 0,
              onClick: () => ops?.moveItem(index, index - 1),
            },
            "Move up",
          ),
          createElement(
            "button",
            {
              type: "button",
              className: "jsf-move-down",
              disabled: index === items.length - 1,
              onClick: () => ops?.moveItem(index, index + 1),
            },
            "Move down",
          ),
          createElement(
            "button",
            {
              type: "button",
              className: "jsf-remove",
              onClick: () => ops?.removeItem(index),
            },
            "Remove",
          ),
        ),
      ),
    ),
    createElement(
      "button",
      {
        type: "button",
        className: "jsf-add",
        onClick: () =>
          ops !== undefined
            ? ops.addItem()
            : onChange([...items, defaultItemValue(node.itemNode)]),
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
  textarea: TextareaField,
  date: DateField,
  datetime: DateTimeField,
  time: TimeField,
  email: EmailField,
  url: UrlField,
  password: PasswordField,
  radio: RadioField,
  range: RangeField,
  group: GroupField,
  options: OptionsField,
  array: ArrayField,
};
