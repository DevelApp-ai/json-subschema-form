import { getContext, setContext } from "svelte";
import type { ExternalStore, FormEngine } from "@json-subschema-form/core";
import { createNodeStoreFactory } from "@json-subschema-form/core";
import { mergeWidgetRegistry } from "./adapter.ts";
import { defaultWidgets } from "./widgets.ts";
import type { PartialWidgetRegistry, WidgetRegistry } from "./types.ts";

/**
 * Provided by JsfForm; consumed through useFormContext/useEngine below.
 * The context is stored as a thunk (read: () => FormContextValue) so a
 * rebuilt engine (new schema identity) reaches consumers, mirroring the
 * Vue adapter's shallowRef provide/inject contract.
 */
export type FormContext = () => FormContextValue;

export interface FormContextValue {
  engine: FormEngine;
  getNodeStore: (nodeId: string) => ExternalStore;
  widgets: WidgetRegistry;
}

export const FormContextKey: symbol = Symbol("json-subschema-form");

/** Called by JsfForm during initialization; the value stays live via the thunk. */
export function provideFormContext(context: () => FormContextValue): void {
  setContext(FormContextKey, context);
}

export function useFormContext(): FormContextValue {
  const context = getContext<FormContext | undefined>(FormContextKey);
  if (context === undefined) {
    throw new Error(
      "json-subschema-form: no JsfForm ancestor. Wrap your components in <JsfForm>.",
    );
  }
  return context();
}

export function useEngine(): FormEngine {
  return useFormContext().engine;
}

/**
 * Convenience for JsfForm: builds the provided context value from a freshly
 * created engine and the merged widget registry.
 */
export function buildFormContext(
  engine: FormEngine,
  widgets?: PartialWidgetRegistry,
): FormContextValue {
  return {
    engine,
    getNodeStore: createNodeStoreFactory(engine),
    widgets: mergeWidgetRegistry(defaultWidgets, widgets as Record<string, unknown> | undefined),
  };
}
