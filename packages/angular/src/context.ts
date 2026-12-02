import { InjectionToken } from "@angular/core";
import type { Signal } from "@angular/core";
import type { ExternalStore, FormEngine } from "@json-subschema-form/core";
import type { WidgetRegistry } from "./types.ts";

export interface FormContextValue {
  engine: FormEngine;
  getNodeStore: (nodeId: string) => ExternalStore;
  widgets: WidgetRegistry;
}

/**
 * Anything exposing the live per-form context signal. JsfFormComponent
 * implements this and provides itself under JSF_FORM (useExisting); every
 * jsf-node in the form's template subtree injects it, so a rebuilt engine
 * (new schema/initialData/uiSchema/widgets identity) reaches every node.
 */
export interface FormContextHost {
  context: Signal<FormContextValue>;
}

/** Provided by jsf-form; injected by jsf-node. */
export const JSF_FORM = new InjectionToken<FormContextHost>("JSF_FORM");
