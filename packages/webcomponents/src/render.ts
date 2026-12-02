import type { ArrayOperations, SubschemaNode } from "@json-subschema-form/core";
import { defaultItemValue } from "./adapter.ts";
import type { WidgetProps, WidgetRegistry } from "./types.ts";

/**
 * Default widgets: unstyled, semantic DOM. Consumers style the jsf-*
 * classes with plain CSS or replace widgets entirely via the jsf-form
 * `widgets` property (the M3 resolution of D0 decision #1). Builders run
 * once per render of their node; the adapter re-invokes them on change.
 */

type WidgetNode = WidgetProps["node"];
type WidgetErrors = WidgetProps["errors"];

function labelText(node: WidgetNode): string {
  return node.label ?? node.pointer;
}

/** UISchema extras for field nodes (all optional, all render-only). */
interface FieldUi {
  placeholder?: string;
  help?: string;
  classNames?: string;
}

function fieldUi(node: WidgetNode): FieldUi {
  return node.ui.kind === "field" ? node.ui : {};
}

/** Merges the adapter class with UISchema classNames. */
function fieldClass(base: string, ui: FieldUi): string {
  return ui.classNames === undefined ? base : `${base} ${ui.classNames}`;
}

function appendHelp(parent: HTMLElement, ui: FieldUi): void {
  if (ui.help === undefined) return;
  const help = document.createElement("p");
  help.className = "jsf-help";
  help.textContent = ui.help;
  parent.append(help);
}

function appendErrors(parent: HTMLElement, errors: WidgetErrors): void {
  if (errors.length === 0) return;
  const list = document.createElement("ul");
  list.className = "jsf-errors";
  for (const error of errors) {
    const item = document.createElement("li");
    item.className = `jsf-error jsf-error-${error.scope}`;
    item.textContent = `${error.message}`;
    list.append(item);
  }
  parent.append(list);
}

function appendLabel(parent: HTMLElement, node: WidgetNode): void {
  const span = document.createElement("span");
  span.className = "jsf-label";
  span.textContent = labelText(node) + (node.required === true ? " *" : "");
  parent.append(span);
}

export function TextWidget(props: WidgetProps): HTMLElement {
  const ui = fieldUi(props.node);
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field", ui);
  appendLabel(label, props.node);
  const input = document.createElement("input");
  input.className = "jsf-input";
  input.type = "text";
  if (ui.placeholder !== undefined) input.placeholder = ui.placeholder;
  input.value = typeof props.value === "string" ? props.value : "";
  input.addEventListener("input", () => props.onChange(input.value));
  label.append(input);
  appendHelp(label, ui);
  appendErrors(label, props.errors);
  return label;
}

export function NumberWidget(props: WidgetProps): HTMLElement {
  const ui = fieldUi(props.node);
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field", ui);
  appendLabel(label, props.node);
  const input = document.createElement("input");
  input.className = "jsf-input";
  input.type = "number";
  if (ui.placeholder !== undefined) input.placeholder = ui.placeholder;
  input.value = typeof props.value === "number" ? String(props.value) : "";
  input.addEventListener("input", () => {
    props.onChange(input.value === "" ? undefined : Number(input.value));
  });
  label.append(input);
  appendHelp(label, ui);
  appendErrors(label, props.errors);
  return label;
}

export function CheckboxWidget(props: WidgetProps): HTMLElement {
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field jsf-field-boolean", fieldUi(props.node));
  const input = document.createElement("input");
  input.className = "jsf-input";
  input.type = "checkbox";
  input.checked = props.value === true;
  input.addEventListener("change", () => props.onChange(input.checked));
  label.append(input);
  appendLabel(label, props.node);
  appendErrors(label, props.errors);
  return label;
}

export function SelectWidget(props: WidgetProps): HTMLElement {
  const options: unknown[] = Array.isArray(props.node.schema.enum) ? (props.node.schema.enum as unknown[]) : [];
  const ui = fieldUi(props.node);
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field", ui);
  appendLabel(label, props.node);
  const select = document.createElement("select");
  select.className = "jsf-input";
  select.append(document.createElement("option"));
  for (const option of options) {
    const element = document.createElement("option");
    element.value = String(option);
    element.textContent = String(option);
    select.append(element);
  }
  select.value = typeof props.value === "string" ? props.value : "";
  select.addEventListener("change", () => props.onChange(select.value));
  label.append(select);
  appendHelp(label, ui);
  appendErrors(label, props.errors);
  return label;
}

/** M13 typed string widgets: the TextWidget markup with a different input type. */
function stringInputWidget(inputType: string): (props: WidgetProps) => HTMLElement {
  return (props) => {
    const ui = fieldUi(props.node);
    const label = document.createElement("label");
    label.className = fieldClass("jsf-field", ui);
    appendLabel(label, props.node);
    const input = document.createElement("input");
    input.className = "jsf-input";
    input.type = inputType;
    if (ui.placeholder !== undefined) input.placeholder = ui.placeholder;
    input.value = typeof props.value === "string" ? props.value : "";
    input.addEventListener("input", () => props.onChange(input.value));
    label.append(input);
    appendHelp(label, ui);
    appendErrors(label, props.errors);
    return label;
  };
}

export const DateWidget = stringInputWidget("date");
export const DateTimeWidget = stringInputWidget("datetime-local");
export const TimeWidget = stringInputWidget("time");
export const EmailWidget = stringInputWidget("email");
export const UrlWidget = stringInputWidget("url");
export const PasswordWidget = stringInputWidget("password");

/** Multiline strings (format: "textarea"); a plain textarea, not an input. */
export function TextareaWidget(props: WidgetProps): HTMLElement {
  const ui = fieldUi(props.node);
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field", ui);
  appendLabel(label, props.node);
  const textarea = document.createElement("textarea");
  textarea.className = "jsf-input";
  textarea.rows = 3;
  if (ui.placeholder !== undefined) textarea.placeholder = ui.placeholder;
  textarea.value = typeof props.value === "string" ? props.value : "";
  textarea.addEventListener("input", () => props.onChange(textarea.value));
  label.append(textarea);
  appendHelp(label, ui);
  appendErrors(label, props.errors);
  return label;
}

/** Radio group over the schema enum (UISchema override; enum defaults to select). */
export function RadioWidget(props: WidgetProps): HTMLElement {
  const options: unknown[] = Array.isArray(props.node.schema.enum) ? (props.node.schema.enum as unknown[]) : [];
  const ui = fieldUi(props.node);
  const fieldset = document.createElement("fieldset");
  fieldset.className = fieldClass("jsf-field jsf-field-radio", ui);
  const legend = document.createElement("legend");
  legend.className = "jsf-legend";
  legend.textContent = labelText(props.node) + (props.node.required === true ? " *" : "");
  fieldset.append(legend);
  const radios = document.createElement("div");
  radios.className = "jsf-radios";
  for (const option of options) {
    const text = String(option);
    const optionLabel = document.createElement("label");
    optionLabel.className = "jsf-radio-option";
    const input = document.createElement("input");
    input.className = "jsf-input";
    input.type = "radio";
    input.name = props.node.id;
    input.value = text;
    input.checked = props.value === text;
    input.addEventListener("change", () => props.onChange(text));
    optionLabel.append(input);
    const span = document.createElement("span");
    span.textContent = text;
    optionLabel.append(span);
    radios.append(optionLabel);
  }
  fieldset.append(radios);
  appendHelp(fieldset, ui);
  appendErrors(fieldset, props.errors);
  return fieldset;
}

/** Number slider (UISchema override); bounds come from minimum/maximum/multipleOf. */
export function RangeWidget(props: WidgetProps): HTMLElement {
  const ui = fieldUi(props.node);
  const schema = props.node.schema as { minimum?: number; maximum?: number; multipleOf?: number };
  const label = document.createElement("label");
  label.className = fieldClass("jsf-field", ui);
  appendLabel(label, props.node);
  const input = document.createElement("input");
  input.className = "jsf-input";
  input.type = "range";
  if (typeof schema.minimum === "number") input.min = String(schema.minimum);
  if (typeof schema.maximum === "number") input.max = String(schema.maximum);
  if (typeof schema.multipleOf === "number") input.step = String(schema.multipleOf);
  input.value = typeof props.value === "number" ? String(props.value) : "";
  input.addEventListener("input", () => {
    props.onChange(input.value === "" ? undefined : Number(input.value));
  });
  label.append(input);
  appendHelp(label, ui);
  appendErrors(label, props.errors);
  return label;
}

export function GroupWidget(props: WidgetProps): HTMLElement {
  const fieldset = document.createElement("fieldset");
  fieldset.className = fieldClass("jsf-group", props.node.ui);
  if (props.node.label !== undefined) {
    const legend = document.createElement("legend");
    legend.className = "jsf-legend";
    legend.textContent = props.node.label;
    fieldset.append(legend);
  }
  fieldset.append(...(props.children ?? []));
  appendErrors(fieldset, props.errors);
  return fieldset;
}

export function OptionsWidget(props: WidgetProps): HTMLElement {
  const fieldset = document.createElement("fieldset");
  fieldset.className = fieldClass("jsf-options", props.node.ui);
  if (props.node.label !== undefined) {
    const legend = document.createElement("legend");
    legend.className = "jsf-legend";
    legend.textContent = props.node.label;
    fieldset.append(legend);
  }
  const hint = document.createElement("p");
  hint.className = "jsf-hint";
  hint.textContent = "Fill in the branch that applies.";
  fieldset.append(hint);
  const options = props.node.options ?? [];
  options.forEach((option: SubschemaNode, index: number) => {
    const branch = document.createElement("div");
    branch.className = "jsf-branch";
    const title = document.createElement("h4");
    title.className = "jsf-branch-title";
    title.textContent = option.label ?? `Option ${index + 1}`;
    branch.append(title);
    branch.append(props.children?.[index] ?? document.createComment(" hidden branch "));
    fieldset.append(branch);
  });
  appendErrors(fieldset, props.errors);
  return fieldset;
}

export function ArrayWidget(props: WidgetProps): HTMLElement {
  const items = Array.isArray(props.value) ? (props.value as unknown[]) : [];
  const ops: ArrayOperations | undefined = props.operations;
  const fieldset = document.createElement("fieldset");
  fieldset.className = fieldClass("jsf-array", props.node.ui);
  if (props.node.label !== undefined) {
    const legend = document.createElement("legend");
    legend.className = "jsf-legend";
    legend.textContent = `${props.node.label} (${items.length})`;
    fieldset.append(legend);
  }
  items.forEach((_, index) => {
    const item = document.createElement("div");
    item.className = "jsf-item";
    const rendered = props.renderItem ? props.renderItem(index) : null;
    if (rendered !== null) item.append(rendered);
    const controls = document.createElement("div");
    controls.className = "jsf-item-controls";
    const moveUp = document.createElement("button");
    moveUp.type = "button";
    moveUp.className = "jsf-move-up";
    moveUp.textContent = "Move up";
    moveUp.disabled = index === 0;
    moveUp.addEventListener("click", () => ops?.moveItem(index, index - 1));
    const moveDown = document.createElement("button");
    moveDown.type = "button";
    moveDown.className = "jsf-move-down";
    moveDown.textContent = "Move down";
    moveDown.disabled = index === items.length - 1;
    moveDown.addEventListener("click", () => ops?.moveItem(index, index + 1));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "jsf-remove";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => ops?.removeItem(index));
    controls.append(moveUp, moveDown, remove);
    item.append(controls);
    fieldset.append(item);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "jsf-add";
  add.textContent = "Add item";
  add.addEventListener("click", () =>
    ops !== undefined
      ? ops.addItem()
      : props.onChange([...items, defaultItemValue(props.itemNode)]),
  );
  fieldset.append(add);
  appendErrors(fieldset, props.errors);
  return fieldset;
}

export const DefaultWidgets: WidgetRegistry = {
  text: TextWidget,
  number: NumberWidget,
  checkbox: CheckboxWidget,
  select: SelectWidget,
  textarea: TextareaWidget,
  date: DateWidget,
  datetime: DateTimeWidget,
  time: TimeWidget,
  email: EmailWidget,
  url: UrlWidget,
  password: PasswordWidget,
  radio: RadioWidget,
  range: RangeWidget,
  group: GroupWidget,
  options: OptionsWidget,
  array: ArrayWidget,
};

/** Re-exported for parity with the other adapters' surface. */
export { defaultItemValue };
