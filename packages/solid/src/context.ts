import { createContext, useContext } from "solid-js";
import type { ExternalStore, FormEngine } from "@json-subschema-form/core";
import { createNodeStoreFactory } from "@json-subschema-form/core";
import { mergeWidgetRegistry } from "./adapter.ts";
import { DefaultRenderObjects } from "./RenderObjects.tsx";
import type { PartialRenderObjectRegistry, RenderObjectRegistry } from "./types.ts";

export interface FormContextValue {
  engine: FormEngine;
  getNodeStore: (nodeId: string) => ExternalStore;
  widgets: RenderObjectRegistry;
}

/**
 * Provided by FormLogic as a thunk (read: () => FormContextValue) so a
 * rebuilt engine (new schema identity) reaches consumers, mirroring the
 * Svelte adapter's context contract.
 */
export type FormContext = () => FormContextValue;

export const FormContext = createContext<FormContext | null>(null);

export function useFormContext(): FormContext {
  const context = useContext(FormContext);
  if (context === null) {
    throw new Error(
      "json-subschema-form: no FormLogic ancestor. Wrap your components in <FormLogic>.",
    );
  }
  return context;
}

export function useEngine(): FormEngine {
  return useFormContext()().engine;
}

/**
 * Convenience for FormLogic: builds the context value from an engine and
 * the merged widget registry (defaults overridden by the `widgets` prop).
 */
export function buildFormContext(
  engine: FormEngine,
  widgets?: PartialRenderObjectRegistry,
): FormContextValue {
  return {
    engine,
    getNodeStore: createNodeStoreFactory(engine),
    widgets: mergeWidgetRegistry(
      DefaultRenderObjects,
      widgets as Record<string, unknown> | undefined,
    ) as RenderObjectRegistry,
  };
}
