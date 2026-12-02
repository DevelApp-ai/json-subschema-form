import { createElement, useMemo } from "react";
import type { ReactNode } from "react";
import type { JsonSchema } from "@json-subschema-form/core";
import { createFormEngine } from "@json-subschema-form/core";
import { FormContext, type FormContextValue } from "./context.ts";
import { createNodeStoreFactory } from "@json-subschema-form/core";
import { DefaultRenderObjects } from "./RenderObjects.ts";
import { SubFormLogic } from "./SubFormLogic.ts";
import type { PartialRenderObjectRegistry, RenderObjectRegistry } from "./types.ts";

export interface FormLogicProps {
  schema: JsonSchema;
  initialData?: unknown;
  /** Pointer-keyed, render-only UISchema rules; see UiRule in the core. */
  uiSchema?: Record<string, unknown>;
  /** Override or extend the default RenderObjects (D0 decision #1, resolved in M3). */
  widgets?: PartialRenderObjectRegistry;
  /** Rendered after the form tree, e.g. a submit button using useEngine(). */
  children?: ReactNode;
}

/**
 * Creates the engine (single source of truth), exposes it via context, and
 * renders the subschema tree. Change the identity of `schema`/`initialData`
 * to build a new engine.
 */
export function FormLogic({
  schema,
  initialData,
  uiSchema,
  widgets,
  children,
}: FormLogicProps) {
  const context = useMemo<FormContextValue>(() => {
    const engine = createFormEngine(schema, initialData, { uiSchema });
    return {
      engine,
      getNodeStore: createNodeStoreFactory(engine),
      widgets: { ...DefaultRenderObjects, ...widgets } as RenderObjectRegistry,
    };
  }, [schema, initialData, uiSchema, widgets]);

  return createElement(
    FormContext.Provider,
    { value: context },
    createElement(SubFormLogic, { nodeId: context.engine.getTree().id }),
    children ?? null,
  );
}
