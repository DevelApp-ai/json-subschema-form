import type { SubschemaNode, UINode, ValidationError } from "@json-subschema-form/core";

/**
 * Svelte-free markup helpers shared by the widget components, mirroring the
 * React/Vue adapters' WidgetMarkup conventions (jsf-* classes, label text,
 * required marker, error list markup).
 */

export function labelText(node: SubschemaNode): string {
  return node.label ?? node.pointer;
}

/** UISchema extras for field nodes; an empty rule set for non-field nodes. */
export function fieldUi(node: SubschemaNode): Partial<Extract<UINode, { kind: "field" }>> {
  return node.ui.kind === "field" ? node.ui : {};
}

/** Merges the adapter class with UISchema classNames. */
export function fieldClass(base: string, classNames: string | undefined): string {
  return classNames === undefined ? base : `${base} ${classNames}`;
}

/** Structural nodes carry classNames on their UINode directly. */
export function nodeClass(base: string, node: SubschemaNode): string {
  const classNames = node.ui.classNames;
  return classNames === undefined ? base : `${base} ${classNames}`;
}

export interface ErrorEntry {
  pointer: string;
  keyword: string;
  scope: "local" | "parent";
  message: string;
}

/** Errors shown under a widget; grouped for the shared markup components. */
export function widgetErrors(errors: ValidationError[]): ErrorEntry[] {
  return errors.map((error) => ({
    pointer: error.pointer,
    keyword: error.keyword,
    scope: error.scope,
    message: error.message,
  }));
}
