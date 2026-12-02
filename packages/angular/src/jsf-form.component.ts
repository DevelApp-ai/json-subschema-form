import { Component, computed, forwardRef, input } from "@angular/core";
import type { Signal } from "@angular/core";
import type { JsonSchema } from "@json-subschema-form/core";
import { createFormEngine, createNodeStoreFactory } from "@json-subschema-form/core";
import { mergeWidgetRegistry } from "./adapter.ts";
import { JSF_FORM, type FormContextValue } from "./context.ts";
import { JsfNodeComponent } from "./jsf-node.component.ts";
import { DefaultWidgets } from "./widgets.ts";
import type { PartialWidgetRegistry, WidgetRegistry } from "./types.ts";

/**
 * Creates the engine (single source of truth), exposes it through the
 * JSF_FORM injection token, and renders the subschema tree. Changing the
 * identity of `schema`/`initialData`/`uiSchema`/`widgets` rebuilds the
 * engine and the context signal carries it to every node, the same
 * contract as the other TS adapters.
 */
@Component({
  selector: "jsf-form",
  standalone: true,
  imports: [JsfNodeComponent],
  template: `
    <jsf-node [nodeId]="rootId()" />
    <ng-content />
  `,
  providers: [{ provide: JSF_FORM, useExisting: forwardRef(() => JsfFormComponent) }],
})
export class JsfFormComponent {
  readonly schema = input.required<JsonSchema>();
  readonly initialData = input<unknown>();
  /** Pointer-keyed, render-only UISchema rules; see UiRule in the core. */
  readonly uiSchema = input<Record<string, unknown>>();
  /** Override or extend the default widgets (D0 decision #1, M3). */
  readonly widgets = input<PartialWidgetRegistry>();

  readonly context: Signal<FormContextValue> = computed(() => {
    const engine = createFormEngine(this.schema(), this.initialData(), { uiSchema: this.uiSchema() });
    return {
      engine,
      getNodeStore: createNodeStoreFactory(engine),
      widgets: mergeWidgetRegistry(
        DefaultWidgets,
        this.widgets() as Record<string, unknown> | undefined,
      ) as WidgetRegistry,
    };
  });

  /** The engine, readable from template references: `<jsf-form #f ... />`. */
  readonly engine = computed(() => this.context().engine);

  readonly rootId = computed(() => this.context().engine.getTree().id);
}
