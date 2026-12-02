import type { Component, JSX } from "solid-js";
import type { ArrayOperations, SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * Props for every RenderObject (default widgets and overrides alike).
 * Mirrors the React adapter's contract: widgets receive their data slice,
 * errors, a change function, and pre-rendered JSX children - nothing more.
 */
export interface RenderObjectProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  /** Sets this node's location to a new value via the engine. */
  onChange: (value: unknown) => void;
  /** M7 engine array operations bound to the node's pointer (array nodes). */
  operations?: ArrayOperations;
  /** Pre-rendered SubFormLogic JSX (group children, options branches). */
  children?: JSX.Element[];
  /** Array item template (array nodes). */
  itemNode?: SubschemaNode;
  /** Renders one existing array item (array nodes). */
  renderItem?: (index: number) => JSX.Element;
}

/**
 * A Solid widget component. Props are typed via RenderObjectProps (the same
 * contract as the React adapter); the registry itself is keyed by name.
 */
export type RenderObject = Component<RenderObjectProps>;

export type RenderObjectRegistry = Record<string, RenderObject>;
export type PartialRenderObjectRegistry = Partial<RenderObjectRegistry>;
