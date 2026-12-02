/** A change step: sets the location at `change` to `value` (engine.change). */
export interface ChangeStep {
  /** JSON Pointer into the data document; "" or "/" replaces the whole document. */
  change: string;
  value: unknown;
}

/**
 * A dedicated array operation step (fixture format v2, M7): the engine op
 * runs against the array at `pointer`; out-of-range indexes are no-ops.
 */
export interface OperationStep {
  op: "addItem" | "removeItem" | "moveItem";
  pointer: string;
  /** addItem: insert index; omitted appends. */
  index?: number;
  /** moveItem: source and destination indexes. */
  from?: number;
  to?: number;
  /** addItem: explicit item value; omitted uses the item template default. */
  value?: unknown;
}

export type FixtureStep = ChangeStep | OperationStep;

/** Stable error projection: no messages, so any implementation can match it. */
export interface ExpectedError {
  pointer: string;
  nodeId: string;
  keyword: string;
  scope: "local" | "parent";
}

export interface FixtureExpectation {
  /**
   * Projected subschema tree after splitting. The projection (defined by the
   * test runner) covers id, pointer, kind, required, label, widget, carried
   * keywords, children, options and array item templates - not the raw schema,
   * so internal representation can evolve without breaking fixtures.
   */
  tree: Record<string, unknown>;
  /** Data state after applying all steps (deep-equal against engine.getData()). */
  dataAfter?: unknown;
  /** Projected, sorted errors from validateAll() after each step. */
  stepErrors?: ExpectedError[][];
  /** Expected submit outcome after all steps. */
  submitResult?: { ok: boolean };
}

export interface Fixture {
  name: string;
  description?: string;
  schema: Record<string, unknown>;
  /**
   * UISchema rules applied at split time: node id (JSON Pointer, `pointer#i`
   * for option branches) to render-only rule (widget, label, hidden, order,
   * placeholder, help, classNames). Never affects validation or submit.
   */
  uiSchema?: Record<string, unknown> | null;
  initialData?: unknown;
  steps?: FixtureStep[];
  expect: FixtureExpectation;
}
