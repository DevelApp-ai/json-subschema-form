import { NgComponentOutlet } from "@angular/common";
import { Component, computed, effect, inject, input, signal } from "@angular/core";
import type { Type } from "@angular/core";
import { findNodeById, getPointer } from "@json-subschema-form/core";
import { bindArrayOperations } from "./adapter.ts";
import { JSF_FORM } from "./context.ts";
import type { ArrayItemView } from "./types.ts";

interface WidgetView {
  component: Type<unknown>;
  inputs: Record<string, unknown>;
}

/**
 * Renders one subschema node: subscribes per node through the core's store
 * factory (a signal version counter; the effect resubscribes when the
 * engine is rebuilt) and delegates entirely to the widget registry via
 * NgComponentOutlet. Structural widgets receive node lists and render
 * `jsf-node` themselves; array items arrive as pre-computed component +
 * inputs bundles (ArrayItemView). No schema parsing, validation, or data
 * mutation happens here. Port of the React adapter's SubFormLogic.
 */
@Component({
  selector: "jsf-node",
  standalone: true,
  imports: [NgComponentOutlet],
  template: `
    @if (view(); as v) {
      <ng-container *ngComponentOutlet="v.component; inputs: v.inputs" />
    }
  `,
})
export class JsfNodeComponent {
  readonly nodeId = input.required<string>();
  private readonly form = inject(JSF_FORM);

  // The version counter is the per-node store snapshot: every store
  // notification bumps it, and the view computed re-renders this node.
  private readonly version = signal(0);

  constructor() {
    // The effect callback receives the cleanup register function: every
    // re-run (engine rebuild or node id change) disposes the previous
    // subscription through it.
    effect((onCleanup) => {
      const store = this.form.context().getNodeStore(this.nodeId());
      onCleanup(store.subscribe(() => this.version.set(store.getVersion())));
    });
  }

  protected readonly view = computed<WidgetView | null>(() => {
    void this.version();
    const context = this.form.context();
    const node = findNodeById(context.engine.getTree(), this.nodeId());
    if (node === undefined) {
      throw new Error(`json-subschema-form: unknown node id '${this.nodeId()}'`);
    }
    const value = getPointer(context.engine.peek(), node.pointer);
    const errors = context.engine.getErrors().filter((error) => error.nodeId === this.nodeId());
    const change = (next: unknown): void => context.engine.change(node.pointer, next);

    // UISchema `hidden`: render-only. The node keeps validating and its
    // data keeps flowing through the engine; only the rendering is skipped.
    if (node.ui.hidden === true) return null;

    if (node.kind === "options") {
      const visible = (node.options ?? []).filter((option) => option.ui.hidden !== true);
      const visibleNode = visible.length === (node.options ?? []).length ? node : { ...node, options: visible };
      const component = context.widgets.options ?? context.widgets.group;
      return { component, inputs: { node: visibleNode, value, errors, onChange: change, options: visible } };
    }

    if (node.kind === "array") {
      const items = Array.isArray(value) ? (value as unknown[]) : [];
      const itemNode = node.itemNode;
      const itemViews: ArrayItemView[] = [];
      if (itemNode !== undefined && itemNode.ui.kind === "field") {
        const itemComponent = context.widgets[itemNode.ui.widget] ?? context.widgets.text;
        items.forEach((_, index) => {
          const itemPointer = `${node.pointer}/${index}`;
          itemViews.push({
            component: itemComponent,
            inputs: {
              node: itemNode,
              value: items[index],
              errors: errors.filter((error) => error.pointer === itemPointer),
              onChange: (itemValue: unknown) => {
                const next = [...items];
                next[index] = itemValue;
                change(next);
              },
            },
          });
        });
      }
      return {
        component: context.widgets.array,
        inputs: {
          node,
          value,
          errors,
          onChange: change,
          operations: bindArrayOperations(context.engine, node.pointer),
          itemNode,
          itemViews,
        },
      };
    }

    if (node.kind === "object") {
      const visible = node.children.filter((child) => child.ui.hidden !== true);
      return { component: context.widgets.group, inputs: { node, value, errors, onChange: change, children: visible } };
    }

    const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
    const component = context.widgets[widgetName] ?? context.widgets.text;
    return { component, inputs: { node, value, errors, onChange: change } };
  });
}
