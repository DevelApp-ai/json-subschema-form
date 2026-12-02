import type { ArrayOperations, SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * Props for every widget builder (defaults and overrides alike). Mirrors the
 * React/Vue/Svelte/Solid adapter contract: widgets receive their data
 * slice, errors, a change function, and pre-rendered DOM - nothing more.
 */
export interface WidgetProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  /** Sets this node's location to a new value via the engine. */
  onChange: (value: unknown) => void;
  /** M7 engine array operations bound to the node's pointer (array nodes). */
  operations?: ArrayOperations;
  /** Pre-rendered jsf-node elements (group children, options branches). */
  children?: HTMLElement[];
  /** Array item template (array nodes). */
  itemNode?: SubschemaNode;
  /** Renders one existing array item (array nodes). */
  renderItem?: (index: number) => HTMLElement | null;
}

/**
 * A vanilla widget builder: returns a DOM element. The registry is keyed
 * by name, mirroring the TS adapters.
 */
export type Widget = (props: WidgetProps) => HTMLElement;

export type WidgetRegistry = Record<string, Widget>;
export type PartialWidgetRegistry = Partial<WidgetRegistry>;
