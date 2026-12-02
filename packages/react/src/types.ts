import type { ComponentType, ReactNode } from "react";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * Engine array operations bound to the node's pointer (M7): widgets express
 * intent (add/remove/move) instead of rebuilding the array through onChange.
 * Out-of-range indexes are no-ops in the engine.
 */
export interface ArrayOperations {
  addItem: (index?: number, value?: unknown) => void;
  removeItem: (index: number) => void;
  moveItem: (from: number, to: number) => void;
}

/**
 * Props for every RenderObject (default widgets and overrides alike).
 * Mirrors the original README contract: widgets receive their data slice,
 * required flag, errors, and a change function - nothing more.
 */
export interface RenderObjectProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  /** Sets this node's location to a new value via the engine. */
  onChange: (value: unknown) => void;
  /**
   * Array operations bound to this node's pointer (array nodes). Present
   * on every array widget render; custom widgets may ignore it.
   */
  operations?: ArrayOperations;
  /** Pre-rendered SubFormLogic elements (group children, options branches). */
  children?: ReactNode[];
  /** Array item template (array nodes). */
  itemNode?: SubschemaNode;
  /** Renders one existing array item (array nodes). */
  renderItem?: (index: number) => ReactNode;
}

export type RenderObject = ComponentType<RenderObjectProps>;
export type RenderObjectRegistry = Record<string, RenderObject>;
export type PartialRenderObjectRegistry = Partial<RenderObjectRegistry>;
