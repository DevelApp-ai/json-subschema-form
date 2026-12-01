import type { VNode } from "vue";
import type { SubschemaNode, ValidationError } from "@json-subschema-form/core";

/**
 * Props for every RenderObject (default widgets and overrides alike).
 * Mirrors the React adapter's contract: widgets receive their data slice,
 * required flag, errors, and a change function - nothing more.
 */
export interface RenderObjectProps {
  node: SubschemaNode;
  value: unknown;
  errors: ValidationError[];
  /** Sets this node's location to a new value via the engine. */
  onChange: (value: unknown) => void;
  /** Pre-rendered SubFormLogic vnodes (group children, options branches). */
  children?: VNode[];
  /** Array item template (array nodes). */
  itemNode?: SubschemaNode;
  /** Renders one existing array item (array nodes). */
  renderItem?: (index: number) => VNode | null;
}

/**
 * A Vue functional widget: a plain render function with a declared props
 * list (so node/value/errors never leak as DOM attrs).
 */
export interface RenderObject {
  (props: RenderObjectProps): VNode;
  props?: string[];
}

export type RenderObjectRegistry = Record<string, RenderObject>;
export type PartialRenderObjectRegistry = Partial<RenderObjectRegistry>;

/** Prop names shared by every RenderObject. */
export const renderObjectPropNames = [
  "node",
  "value",
  "errors",
  "onChange",
  "children",
  "itemNode",
  "renderItem",
];
