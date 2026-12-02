import type { JsonSchema, SubschemaNode, UINode } from "./types.ts";
import type { RefResolver } from "./refresolver.ts";
import { createRefResolver } from "./refresolver.ts";
import { escapeToken } from "./pointer.ts";
import { applyUiSchema } from "./uischema.ts";

/**
 * Splits a JSON Schema into a tree of self-contained subschema nodes.
 *
 * Structural rules (see ARCHITECTURE.md, "Splitter rules"):
 * - properties and prefixItems produce child nodes (positional items use /0, /1, ...).
 * - arrays get an item template node at pointer \"/-\".
 * - anyOf/oneOf become option nodes; if/then/else stays on the schema for M2 validation.
 * - patternProperties/additionalProperties stay on the schema; they are data-dependent.
 * - required is lifted onto each child node as `required: boolean`.
 * - node ids are the node's pointer (plus \"#i\" for option branches), so component
 *   identity survives re-splits as long as data locations persist.
 * - UISchema rules (render-only) refine UINodes, labels, and child order.
 *
 * Output is memoized per (schema, uiSchema) identity pair.
 */
const rootTreeCache = new WeakMap<object, Map<object | undefined, SubschemaNode>>();

export function splitRoot(schema: JsonSchema, uiSchema?: Record<string, unknown>): SubschemaNode {
  let byUiSchema = rootTreeCache.get(schema);
  if (byUiSchema === undefined) {
    byUiSchema = new Map();
    rootTreeCache.set(schema, byUiSchema);
  }
  const cached = byUiSchema.get(uiSchema);
  if (cached !== undefined) return cached;
  const resolver = createRefResolver(schema);
  const tree = splitNode(schema, "", undefined, false, resolver);
  applyUiSchema(tree, uiSchema);
  byUiSchema.set(uiSchema, tree);
  return tree;
}

function splitNode(
  rawSchema: JsonSchema,
  pointer: string,
  inheritedLabel: string | undefined,
  requiredInParent: boolean,
  resolver: RefResolver,
  optionIndex?: number,
): SubschemaNode {
  const schema = resolver.resolve(rawSchema);
  const label = typeof schema.title === "string" ? schema.title : inheritedLabel;
  const id = optionIndex === undefined ? pointer : `${pointer}#${optionIndex}`;

  if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) {
    const branches = (Array.isArray(schema.anyOf) ? schema.anyOf : schema.oneOf) as JsonSchema[];
    const optionNodes = branches.map((branch, index) =>
      splitNode(branch, pointer, label, false, resolver, index),
    );
    const ui: UINode = { kind: "options", label, options: optionNodes.map((option) => option.ui) };
    return {
      id,
      pointer,
      kind: "options",
      label,
      required: requiredInParent,
      schema,
      children: [],
      options: optionNodes,
      ui,
    };
  }

  const kind = kindOf(schema);

  if (kind === "object") {
    const children = Object.entries(schema.properties ?? {}).map(([name, propertySchema]) =>
      splitNode(
        propertySchema,
        `${pointer}/${escapeToken(name)}`,
        name,
        (schema.required ?? []).includes(name),
        resolver,
      ),
    );
    const ui: UINode = { kind: "group", label, children: children.map((child) => child.ui) };
    return { id, pointer, kind, label, required: requiredInParent, schema, children, ui };
  }

  if (kind === "array") {
    // draft-07 tuple form (items as array) is treated as prefixItems.
    const prefix: JsonSchema[] = schema.prefixItems ?? (Array.isArray(schema.items) ? schema.items : []);
    const children = prefix.map((itemSchema, index) =>
      splitNode(itemSchema, `${pointer}/${index}`, `item ${index + 1}`, false, resolver),
    );
    const itemsSchema = Array.isArray(schema.items) ? undefined : schema.items;
    const itemNode =
      itemsSchema !== undefined
        ? splitNode(itemsSchema, `${pointer}/-`, label, false, resolver)
        : undefined;
    const ui: UINode = { kind: "group", label, children: children.map((child) => child.ui) };
    return { id, pointer, kind, label, required: requiredInParent, schema, children, itemNode, ui };
  }

  const ui: UINode = { kind: "field", label: label ?? pointer, widget: defaultWidget(schema, kind) };
  return { id, pointer, kind, label, required: requiredInParent, schema, children: [], ui };
}

function kindOf(schema: JsonSchema): string {
  const type = schema.type;
  if (typeof type === "string") return type;
  if (Array.isArray(type)) {
    if (type.includes("object")) return "object";
    if (type.includes("array")) return "array";
    return type[0] ?? "any";
  }
  if (schema.properties !== undefined) return "object";
  if (schema.items !== undefined || schema.prefixItems !== undefined) return "array";
  return "any";
}

function defaultWidget(schema: JsonSchema, kind: string): string {
  if (Array.isArray(schema.enum)) return "select";
  switch (kind) {
    case "boolean":
      return "checkbox";
    case "integer":
    case "number":
      return "number";
    case "string":
      return stringWidget(schema);
    default:
      return "text";
  }
}

/**
 * Format-driven string widgets (M13): the standard formats date, date-time,
 * time, email, and uri map to typed inputs; password and textarea are
 * library conventions for secret and multiline strings. Unknown or absent
 * formats stay text, and enum still wins before this (via defaultWidget).
 */
function stringWidget(schema: JsonSchema): string {
  const format = typeof schema.format === "string" ? schema.format : "";
  switch (format) {
    case "date":
      return "date";
    case "date-time":
      return "datetime";
    case "time":
      return "time";
    case "email":
      return "email";
    case "uri":
      return "url";
    case "password":
      return "password";
    case "textarea":
      return "textarea";
    default:
      return "text";
  }
}
