import type { SubschemaNode } from "../src/index.ts";

/**
 * Readable projection of a subschema tree for conformance fixtures.
 * The projection pins observable structure (ids, pointers, kinds, required
 * flags, widgets, carried keywords) without pinning internal representation.
 */
export interface TreeProjection {
  id: string;
  pointer: string;
  kind: string;
  required: boolean;
  label?: string;
  widget?: string;
  /** UISchema extras, present only when a rule set them. */
  hidden?: boolean;
  placeholder?: string;
  help?: string;
  classNames?: string;
  carries?: string[];
  children?: TreeProjection[];
  options?: TreeProjection[];
  item?: TreeProjection;
}

const CARRIES = ["allOf", "if", "then", "else", "patternProperties", "additionalProperties"];

export function projectTree(node: SubschemaNode): TreeProjection {
  const projection: TreeProjection = {
    id: node.id,
    pointer: node.pointer,
    kind: node.kind,
    required: node.required,
  };
  if (node.label !== undefined) projection.label = node.label;
  if (node.ui.hidden === true) projection.hidden = true;
  if (node.ui.classNames !== undefined) projection.classNames = node.ui.classNames;
  if (node.ui.kind === "field") {
    projection.widget = node.ui.widget;
    if (node.ui.placeholder !== undefined) projection.placeholder = node.ui.placeholder;
    if (node.ui.help !== undefined) projection.help = node.ui.help;
  }
  const carries = CARRIES.filter((keyword) => keyword in (node.schema as Record<string, unknown>));
  if (carries.length > 0) projection.carries = carries;
  if (node.children.length > 0) projection.children = node.children.map(projectTree);
  if (node.options !== undefined) projection.options = node.options.map(projectTree);
  if (node.itemNode !== undefined) projection.item = projectTree(node.itemNode);
  return projection;
}
