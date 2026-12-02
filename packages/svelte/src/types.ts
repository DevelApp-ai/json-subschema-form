import type { Component, Snippet } from "svelte";
import type { ArrayOperations, SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * Props for every widget component (defaults and overrides alike). Mirrors
 * the React/Vue adapter contract: widgets receive their data slice, errors,
 * a change function, and pre-rendered snippet content - nothing more.
 */

/** Field widgets (text, number, checkbox, select). */
export interface FieldWidgetProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  onChange: (value: unknown) => void;
}

/** Group widget: children arrive as a pre-rendered snippet. */
export interface GroupWidgetProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  onChange: (value: unknown) => void;
  children: Snippet;
}

/** Options widget: visible branches plus a snippet rendered per branch index. */
export interface OptionsWidgetProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  onChange: (value: unknown) => void;
  /** Visible branches (hidden ones filtered by JsfNode before rendering). */
  options: SubschemaNode[];
  branch: Snippet<[number]>;
}

/** Array widget: per-item snippet + the M7 engine operations bound to the pointer. */
export interface ArrayWidgetProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  onChange: (value: unknown) => void;
  /** M7 engine ops bound to the node's pointer; JsfNode always passes them. */
  operations?: ArrayOperations;
  itemNode: SubschemaNode | undefined;
  item: Snippet<[number]>;
}

/**
 * A widget component. Props are typed per widget (the *WidgetProps above);
 * the registry itself is keyed by name, mirroring the TS adapters.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WidgetComponent = Component<any, any>;

export type WidgetRegistry = Record<string, WidgetComponent>;
export type PartialWidgetRegistry = Partial<WidgetRegistry>;
