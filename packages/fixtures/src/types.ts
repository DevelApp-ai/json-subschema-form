export interface FixtureStep {
  /** JSON Pointer into the data document; "" or "/" replaces the whole document. */
  change: string;
  value: unknown;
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
}

export interface Fixture {
  name: string;
  description?: string;
  schema: Record<string, unknown>;
  /** Accepted but not consumed in M1; override semantics land with the adapters (M3). */
  uiSchema?: Record<string, unknown> | null;
  initialData?: unknown;
  steps?: FixtureStep[];
  expect: FixtureExpectation;
}
