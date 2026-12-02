/**
 * Minimal JSON Schema model used by the splitter.
 * Unknown keywords are carried through untouched, never interpreted here;
 * interpretation is the job of the validation stack.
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
  not?: JsonSchema;
  if?: JsonSchema;
  then?: JsonSchema;
  else?: JsonSchema;
  title?: string;
  description?: string;
  enum?: unknown[];
  const?: unknown;
  /** Numeric assertion keywords, typed for the validation stack. */
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  /** String and collection bounds, typed for the validation stack. */
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  minProperties?: number;
  maxProperties?: number;
  pattern?: string;
  uniqueItems?: boolean;
  /** Dependencies, typed for the validation stack. */
  dependentRequired?: Record<string, string[]>;
  dependentSchemas?: Record<string, JsonSchema>;
  [keyword: string]: unknown;
}

/**
 * One UISchema rule. A UiSchema maps node ids to rules; a node's id is its
 * JSON Pointer ("" for the root), plus a `#i` suffix for anyOf/oneOf branches.
 * UISchema is render-only: it never changes validation, data, or submit.
 */
export interface UiRule {
  /** Field widget name, resolved against the adapter's widget registry. */
  widget?: string;
  /** Replaces the label text on the node and its UINode. */
  label?: string;
  /** Omits the node from rendering; data and validation are unchanged. */
  hidden?: boolean;
  /** Stable sort weight among group siblings; default 0. */
  order?: number;
  /** Input placeholder (text and number widgets). */
  placeholder?: string;
  /** Helper text rendered under the field. */
  help?: string;
  /** Extra class names for the widget's root element. */
  classNames?: string;
}

/** UISchema: node id -> render rule. Raw JSON, so entries are coerced, not trusted. */
export type UiSchema = Record<string, UiRule>;

/**
 * Normalized UI node produced by the default UISchema generator, then
 * refined by UISchema rules. Optional keys are only present when a rule
 * set them, so schema-generated trees stay byte-identical without rules.
 */
export type UINode =
  | {
      kind: "field";
      label: string;
      widget: string;
      hidden?: boolean;
      placeholder?: string;
      help?: string;
      classNames?: string;
    }
  | { kind: "group"; label?: string; children: UINode[]; hidden?: boolean; classNames?: string }
  | { kind: "options"; label?: string; options: UINode[]; hidden?: boolean; classNames?: string };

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

/**
 * A routed validation error. `scope` is "local" when the failed keyword is
 * applied directly to the instance location, and "parent" when the rule
 * depends on more than that location (allOf, if/then/else, anyOf/oneOf
 * failure, not, dependent*).
 */
export interface ValidationError {
  /** Instance location (JSON Pointer, RFC 6901). */
  pointer: string;
  /** Keyword location in the schema, e.g. /properties/age/minimum. */
  schemaPath: string;
  /** Owning subschema node: where an adapter should display the error. */
  nodeId: string;
  keyword: string;
  message: string;
  scope: "local" | "parent";
}

export interface SubmitResult {
  ok: boolean;
  errors: ValidationError[];
  /** Deep copy of the data document, present when ok is true. */
  data?: unknown;
}

export type EngineEvent =
  | { type: "nodeChanged"; pointer: string }
  | { type: "nodeValidated"; nodeId: string; errors: ValidationError[] }
  /** The accumulated error state changed; carries the full current set. */
  | { type: "errorsUpdated"; errors: ValidationError[] }
  | { type: "submitBlocked"; errors: ValidationError[] }
  | { type: "submitSucceeded"; data: unknown };

/**
 * Dedicated array operations (D0 decision #3): adapters express intent
 * instead of rebuilding the whole array through change(). Out-of-range
 * indexes are no-ops (never throws), so widgets can render them freely.
 */
export interface ArrayOperations {
  /**
   * Appends the item template's default value, or inserts an explicit value
   * at `index` (clamped to [0, length]). `value` omitted: derived from the
   * item template's kind, exactly like the adapters' defaultItemValue.
   */
  addItem: (index?: number, value?: unknown) => void;
  /** Removes the item at `index`; no-op when out of range. */
  removeItem: (index: number) => void;
  /** Moves the item at `from` to `to`; no-op when either is out of range. */
  moveItem: (from: number, to: number) => void;
}

/** The engine contract from ARCHITECTURE.md (M2 surface + M7 array ops). */
export interface FormEngine {
  getTree(): SubschemaNode;
  getData(): unknown;
  /**
   * Raw internal data reference. Read-only! Adapters use it to read slices
   * with stable identity (immutable structural sharing keeps untouched
   * slices identical across changes); use getData() for safe copies.
   */
  peek(): unknown;
  change(pointer: string, value: unknown): void;
  /**
   * Dedicated array operations (D0 decision #3). Each op mutates the array
   * at `pointer`, emits nodeChanged for it, and validates the owning node,
   * exactly like change(). Out-of-range indexes are no-ops.
   */
  addItem(pointer: string, index?: number, value?: unknown): void;
  removeItem(pointer: string, index: number): void;
  moveItem(pointer: string, from: number, to: number): void;
  subscribe(listener: (event: EngineEvent) => void): () => void;
  /** Validates one node's subschema against its slice and updates its error entry. */
  validateNode(nodeId: string): ValidationError[];
  /** Revalidates every structural node; rebuilds the error state. */
  validateAll(): ValidationError[];
  /** validateAll + submit event; returns a data snapshot on success. */
  submit(): SubmitResult;
  /** Accumulated error state since the last validation calls. */
  getErrors(): ValidationError[];
}
