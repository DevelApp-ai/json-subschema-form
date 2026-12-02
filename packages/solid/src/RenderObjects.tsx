import type { JSX } from "solid-js";
import type { ArrayOperations } from "@json-subschema-form/core";
import { defaultItemValue } from "./adapter.ts";
import type { RenderObject, RenderObjectProps } from "./types.ts";

/**
 * Default RenderObjects: unstyled, semantic markup. Consumers style the
 * jsf-* classes or replace widgets entirely via FormLogic's `widgets`
 * prop (the M3 resolution of D0 decision #1). Solid markup notes: `class`
 * instead of className, and onInput (not onChange) for live text updates.
 */

type WidgetNode = RenderObjectProps["node"];
type WidgetErrors = RenderObjectProps["errors"];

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

function helpNode(ui: FieldUi): JSX.Element {
  return ui.help === undefined ? null : <p class="jsf-help">{ui.help}</p>;
}

function errorsList(errors: WidgetErrors): JSX.Element[] {
  if (errors.length === 0) return [];
  return [
    <ul class="jsf-errors">
      {errors.map((error) => (
        <li class={`jsf-error jsf-error-${error.scope}`}>{`${error.message}`}</li>
      ))}
    </ul>,
  ];
}

export const TextField: RenderObject = (props) => {
  const ui = fieldUi(props.node);
  return (
    <label class={fieldClass("jsf-field", ui)}>
      <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
      <input
        class="jsf-input"
        type="text"
        placeholder={ui.placeholder}
        value={typeof props.value === "string" ? props.value : ""}
        onInput={(event) => props.onChange(event.currentTarget.value)}
      />
      {helpNode(ui)}
      {errorsList(props.errors)}
    </label>
  );
};

export const NumberField: RenderObject = (props) => {
  const ui = fieldUi(props.node);
  return (
    <label class={fieldClass("jsf-field", ui)}>
      <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
      <input
        class="jsf-input"
        type="number"
        placeholder={ui.placeholder}
        value={typeof props.value === "number" ? String(props.value) : ""}
        onInput={(event) => {
          const raw = event.currentTarget.value;
          props.onChange(raw === "" ? undefined : Number(raw));
        }}
      />
      {helpNode(ui)}
      {errorsList(props.errors)}
    </label>
  );
};

export const CheckboxField: RenderObject = (props) => (
  <label class={fieldClass("jsf-field jsf-field-boolean", fieldUi(props.node))}>
    <input
      class="jsf-input"
      type="checkbox"
      checked={props.value === true}
      onChange={(event) => props.onChange(event.currentTarget.checked)}
    />
    <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
    {errorsList(props.errors)}
  </label>
);

export const SelectField: RenderObject = (props) => {
  const options: unknown[] = Array.isArray(props.node.schema.enum) ? (props.node.schema.enum as unknown[]) : [];
  const ui = fieldUi(props.node);
  return (
    <label class={fieldClass("jsf-field", ui)}>
      <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
      <select
        class="jsf-input"
        value={typeof props.value === "string" ? props.value : ""}
        onChange={(event) => props.onChange(event.currentTarget.value)}
      >
        <option value=""></option>
        {options.map((option) => (
          <option value={String(option)}>{String(option)}</option>
        ))}
      </select>
      {helpNode(ui)}
      {errorsList(props.errors)}
    </label>
  );
};

/** M13 typed string widgets: the TextField markup with a different input type. */
function stringInputWidget(inputType: string): RenderObject {
  return (props) => {
    const ui = fieldUi(props.node);
    return (
      <label class={fieldClass("jsf-field", ui)}>
        <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
        <input
          class="jsf-input"
          type={inputType}
          placeholder={ui.placeholder}
          value={typeof props.value === "string" ? props.value : ""}
          onInput={(event) => props.onChange(event.currentTarget.value)}
        />
        {helpNode(ui)}
        {errorsList(props.errors)}
      </label>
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
export const TextareaField: RenderObject = (props) => {
  const ui = fieldUi(props.node);
  return (
    <label class={fieldClass("jsf-field", ui)}>
      <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
      <textarea
        class="jsf-input"
        rows={3}
        placeholder={ui.placeholder}
        value={typeof props.value === "string" ? props.value : ""}
        onInput={(event) => props.onChange(event.currentTarget.value)}
      />
      {helpNode(ui)}
      {errorsList(props.errors)}
    </label>
  );
};

/** Radio group over the schema enum (UISchema override; enum defaults to select). */
export const RadioField: RenderObject = (props) => {
  const options: unknown[] = Array.isArray(props.node.schema.enum) ? (props.node.schema.enum as unknown[]) : [];
  const ui = fieldUi(props.node);
  return (
    <fieldset class={fieldClass("jsf-field jsf-field-radio", ui)}>
      <legend class="jsf-legend">{labelText(props.node) + (props.node.required ? " *" : "")}</legend>
      <div class="jsf-radios">
        {options.map((option) => {
          const text = String(option);
          return (
            <label class="jsf-radio-option">
              <input
                class="jsf-input"
                type="radio"
                name={props.node.id}
                value={text}
                checked={props.value === text}
                onChange={() => props.onChange(text)}
              />
              <span>{text}</span>
            </label>
          );
        })}
      </div>
      {helpNode(ui)}
      {errorsList(props.errors)}
    </fieldset>
  );
};

/** Number slider (UISchema override); bounds come from minimum/maximum/multipleOf. */
export const RangeField: RenderObject = (props) => {
  const ui = fieldUi(props.node);
  const schema = props.node.schema as { minimum?: number; maximum?: number; multipleOf?: number };
  return (
    <label class={fieldClass("jsf-field", ui)}>
      <span class="jsf-label">{labelText(props.node) + (props.node.required ? " *" : "")}</span>
      <input
        class="jsf-input"
        type="range"
        min={typeof schema.minimum === "number" ? schema.minimum : undefined}
        max={typeof schema.maximum === "number" ? schema.maximum : undefined}
        step={typeof schema.multipleOf === "number" ? schema.multipleOf : undefined}
        value={typeof props.value === "number" ? String(props.value) : ""}
        onInput={(event) => {
          const raw = event.currentTarget.value;
          props.onChange(raw === "" ? undefined : Number(raw));
        }}
      />
      {helpNode(ui)}
      {errorsList(props.errors)}
    </label>
  );
};

export const GroupField: RenderObject = (props) => (
  <fieldset class={fieldClass("jsf-group", props.node.ui)}>
    {props.node.label !== undefined ? <legend class="jsf-legend">{props.node.label}</legend> : null}
    {props.children ?? []}
    {errorsList(props.errors)}
  </fieldset>
);

export const OptionsField: RenderObject = (props) => (
  <fieldset class={fieldClass("jsf-options", props.node.ui)}>
    {props.node.label !== undefined ? <legend class="jsf-legend">{props.node.label}</legend> : null}
    <p class="jsf-hint">Fill in the branch that applies.</p>
    {(props.node.options ?? []).map((option, index) => (
      <div class="jsf-branch">
        <h4 class="jsf-branch-title">{option.label ?? `Option ${index + 1}`}</h4>
        {props.children?.[index] ?? null}
      </div>
    ))}
    {errorsList(props.errors)}
  </fieldset>
);

export const ArrayField: RenderObject = (props) => {
  const items = Array.isArray(props.value) ? (props.value as unknown[]) : [];
  const ops: ArrayOperations | undefined = props.operations;
  return (
    <fieldset class={fieldClass("jsf-array", props.node.ui)}>
      {props.node.label !== undefined ? (
        <legend class="jsf-legend">{`${props.node.label} (${items.length})`}</legend>
      ) : null}
      {items.map((_, index) => (
        <div class="jsf-item">
          {props.renderItem ? props.renderItem(index) : null}
          <div class="jsf-item-controls">
            <button
              type="button"
              class="jsf-move-up"
              disabled={index === 0}
              onClick={() => ops?.moveItem(index, index - 1)}
            >
              Move up
            </button>
            <button
              type="button"
              class="jsf-move-down"
              disabled={index === items.length - 1}
              onClick={() => ops?.moveItem(index, index + 1)}
            >
              Move down
            </button>
            <button type="button" class="jsf-remove" onClick={() => ops?.removeItem(index)}>
              Remove
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        class="jsf-add"
        onClick={() =>
          ops !== undefined
            ? ops.addItem()
            : props.onChange([...items, defaultItemValue(props.itemNode)])
        }
      >
        Add item
      </button>
      {errorsList(props.errors)}
    </fieldset>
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

/** Re-exported for parity with the React adapter's surface. */
export { defaultItemValue };

