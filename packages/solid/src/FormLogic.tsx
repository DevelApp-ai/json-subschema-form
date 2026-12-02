import { createMemo, type JSX } from "solid-js";
import type { JsonSchema } from "@json-subschema-form/core";
import { createFormEngine } from "@json-subschema-form/core";
import { FormContext, buildFormContext, type FormContextValue } from "./context.ts";
import { SubFormLogic } from "./SubFormLogic.tsx";
import type { PartialRenderObjectRegistry } from "./types.ts";

export interface FormLogicProps {
  schema: JsonSchema;
  initialData?: unknown;
  /** Pointer-keyed, render-only UISchema rules; see UiRule in the core. */
  uiSchema?: Record<string, unknown>;
  /** Override or extend the default RenderObjects (D0 decision #1, M3). */
  widgets?: PartialRenderObjectRegistry;
  /** Rendered after the form tree, e.g. a submit button using useEngine(). */
  children?: JSX.Element;
}

/**
 * Creates the engine (single source of truth), exposes it via context, and
 * renders the subschema tree. The provided value is a thunk over a memo
 * keyed on the props identity: change `schema`/`initialData`/`uiSchema`/
 * `widgets` and a new engine reaches every consumer, mirroring the Svelte
 * adapter's context contract.
 */
export function FormLogic(props: FormLogicProps): JSX.Element {
  const context = createMemo<FormContextValue>(() =>
    buildFormContext(
      createFormEngine(props.schema, props.initialData, { uiSchema: props.uiSchema }),
      props.widgets,
    ),
  );

  return (
    <FormContext.Provider value={context}>
      <SubFormLogic nodeId={context().engine.getTree().id} />
      {props.children}
    </FormContext.Provider>
  );
}
