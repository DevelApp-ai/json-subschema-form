import type { Type } from "@angular/core";
import type { ArrayOperations, SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * One array item view: the leaf widget component plus its inputs. This is
 * the Angular port of the TS adapters' renderItem(index) - templates cannot
 * receive callbacks that return views, so the adapter pre-computes one
 * component + inputs bundle per item and the array widget renders them
 * through NgComponentOutlet.
 */
export interface ArrayItemView {
  component: Type<unknown>;
  inputs: Record<string, unknown>;
}

/**
 * The widget registry contract: Angular components (standalone, signal
 * inputs) keyed by widget name, mirroring the TS adapters. Structural
 * widgets receive node lists instead of pre-rendered elements (Angular
 * views cannot cross the template boundary); they render the adapter's own
 * `jsf-node` component, so widget overrides arrange content but never
 * touch the engine, schema, or data.
 */
export type WidgetRegistry = Record<string, Type<unknown>>;
export type PartialWidgetRegistry = Partial<WidgetRegistry>;

/** Input names shared by the default widgets (documented contract). */
export interface WidgetInputs {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  onChange: (value: unknown) => void;
  /** M7 engine array operations bound to the node's pointer (array nodes). */
  operations?: ArrayOperations;
  /** Visible child nodes (group nodes). */
  children?: SubschemaNode[];
  /** Visible branch nodes (options nodes). */
  options?: SubschemaNode[];
  /** Array item template (array nodes). */
  itemNode?: SubschemaNode;
  /** Per-item widget views (array nodes). */
  itemViews?: ArrayItemView[];
}
