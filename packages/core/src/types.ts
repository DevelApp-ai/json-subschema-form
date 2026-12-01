/**
 * Minimal JSON Schema model used by the splitter.
 * Unknown keywords are carried through untouched, never interpreted here;
 * interpretation is the job of the validation stack (M2).
 */
export interface JsonSchema {
  $ref?: string;
  $defs?: Record<string, JsonSchema>;
  definitions?: Record<string, JsonSchema>;
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema | JsonSchema[];
  prefixItems?: JsonSchema[];
  additionalProperties?: boolean | JsonSchema;
  patternProperties?: Record<string, JsonSchema>;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
  if?: JsonSchema;
  then?: JsonSchema;
  else?: JsonSchema;
  title?: string;
  description?: string;
  enum?: unknown[];
  const?: unknown;
  [keyword: string]: unknown;
}

/** Normalized UI node produced by the default UISchema generator. */
export type UINode =
  | { kind: "field"; label: string; widget: string }
  | { kind: "group"; label?: string; children: UINode[] }
  | { kind: "options"; label?: string; options: UINode[] };

/**
 * A self-contained subschema at a known location in the data document.
 * `schema` has all $refs inlined, so node validation never depends on
 * another node's schema.
 */
export interface SubschemaNode {
  /** Stable node id. Derived from the pointer (plus `#i` for option branches). */
  id: string;
  /** JSON Pointer (RFC 6901) into the data document. "" is the root. */
  pointer: string;
  /** Structural kind: object, array, string, integer, number, boolean, null, any, options. */
  kind: string;
  label: string | undefined;
  /** True when the parent schema lists this location in its `required` array. */
  required: boolean;
  schema: JsonSchema;
  children: SubschemaNode[];
  /** Present when kind is "options" (anyOf/oneOf branches). */
  options?: SubschemaNode[];
  /** Array item template; pointer ends in "/-" (append marker). */
  itemNode?: SubschemaNode;
  ui: UINode;
}

export type EngineEvent = { type: "nodeChanged"; pointer: string };

/**
 * M1 surface of the engine contract from ARCHITECTURE.md.
 * validateNode / validateAll / submit and their events land with M2.
 */
export interface FormEngine {
  getTree(): SubschemaNode;
  getData(): unknown;
  change(pointer: string, value: unknown): void;
  subscribe(listener: (event: EngineEvent) => void): () => void;
}
