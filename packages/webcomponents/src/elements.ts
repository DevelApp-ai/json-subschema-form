import type { ExternalStore, FormEngine, JsonSchema } from "@json-subschema-form/core";
import { createFormEngine, createNodeStoreFactory, findNodeById, getPointer } from "@json-subschema-form/core";
import { bindArrayOperations, mergeWidgetRegistry } from "./adapter.ts";
import { createNodeBinding } from "./binding.ts";
import { DefaultWidgets } from "./render.ts";
import type { PartialWidgetRegistry, WidgetRegistry } from "./types.ts";

/**
 * Vanilla custom elements around the core engine. `jsf-form` creates the
 * engine (single source of truth) and exposes it as a property; `jsf-node`
 * renders one subschema node: it subscribes per node through the DOM-free
 * binding and re-renders its widget subtree on every store notification,
 * delegating entirely to the widget registry. Light DOM only (no shadow
 * root), so consumers style the jsf-* classes with plain CSS. No schema
 * parsing, validation, or data mutation happens here.
 */

export interface JsfFormInit {
  schema: JsonSchema;
  initialData?: unknown;
  uiSchema?: Record<string, unknown>;
  widgets?: PartialWidgetRegistry;
}

export class JsfFormElement extends HTMLElement {
  private _schema?: JsonSchema;
  private _initialData?: unknown;
  private _uiSchema?: Record<string, unknown>;
  private _widgetOverrides?: PartialWidgetRegistry;
  private _engine?: FormEngine;
  private _getNodeStore?: (nodeId: string) => ExternalStore;
  private _registry?: WidgetRegistry;
  private _root?: JsfNodeElement;

  get schema(): JsonSchema | undefined {
    return this._schema;
  }
  set schema(next: JsonSchema | undefined) {
    this._schema = next;
    this._rebuild();
  }

  get initialData(): unknown {
    return this._initialData;
  }
  set initialData(next: unknown) {
    this._initialData = next;
    this._rebuild();
  }

  get uiSchema(): Record<string, unknown> | undefined {
    return this._uiSchema;
  }
  set uiSchema(next: Record<string, unknown> | undefined) {
    this._uiSchema = next;
    this._rebuild();
  }

  /** Consumer widget overrides over DefaultWidgets (D0 decision #1, M3). */
  get widgets(): PartialWidgetRegistry | undefined {
    return this._widgetOverrides;
  }
  set widgets(next: PartialWidgetRegistry | undefined) {
    this._widgetOverrides = next;
    this._rebuild();
  }

  /** The engine, for submit/validate calls from outside the form tree. */
  get engine(): FormEngine {
    if (this._engine === undefined) {
      throw new Error("json-subschema-form: set the jsf-form schema property before reading the engine");
    }
    return this._engine;
  }

  /** Convenience: initialize all four inputs in one rebuild. */
  init(options: JsfFormInit): void {
    this._schema = options.schema;
    this._initialData = options.initialData;
    this._uiSchema = options.uiSchema;
    this._widgetOverrides = options.widgets;
    this._rebuild();
  }

  connectedCallback(): void {
    this._renderRoot();
  }

  disconnectedCallback(): void {
    this._root?.remove();
    this._root = undefined;
  }

  /**
   * (Re)builds the engine from the current property identities, then
   * remounts the root node - the same contract as the TS adapters'
   * context identity: change `schema`/`initialData`/`uiSchema`/`widgets`
   * and every consumer sees the new engine.
   */
  private _rebuild(): void {
    if (this._schema === undefined) return;
    this._engine = createFormEngine(this._schema, this._initialData, { uiSchema: this._uiSchema });
    this._getNodeStore = createNodeStoreFactory(this._engine);
    this._registry = mergeWidgetRegistry(
      DefaultWidgets,
      this._widgetOverrides as Record<string, unknown> | undefined,
    );
    if (this.isConnected) this._renderRoot();
  }

  private _renderRoot(): void {
    if (this._engine === undefined) return;
    this._root?.remove();
    const root = createNodeElement(this, this._engine.getTree().id);
    this._root = root;
    this.insertBefore(root, this.firstChild);
  }

  /** Store factory for jsf-node subscriptions (the BindingTarget contract). */
  get getNodeStore(): (nodeId: string) => ExternalStore {
    if (this._getNodeStore === undefined) {
      throw new Error("json-subschema-form: jsf-form has no engine yet; set the schema property first");
    }
    return this._getNodeStore;
  }

  /** The merged widget registry; jsf-node reads it on every render. */
  get widgetRegistry(): WidgetRegistry {
    if (this._registry === undefined) {
      throw new Error("json-subschema-form: jsf-form has no engine yet; set the schema property first");
    }
    return this._registry;
  }
}

export class JsfNodeElement extends HTMLElement {
  static get observedAttributes(): string[] {
    return ["node-id"];
  }

  /** Form context: set by the adapter code that creates this node element. */
  form?: JsfFormElement;
  nodeId: string | null = null;
  private binding?: ReturnType<typeof createNodeBinding>;

  attributeChangedCallback(name: string, _old: string | null, next: string | null): void {
    if (name !== "node-id") return;
    this.nodeId = next;
    if (this.isConnected && this.form !== undefined) {
      this._subscribe();
      this._render();
    }
  }

  connectedCallback(): void {
    if (this.form === undefined || this.nodeId === null) return;
    this._subscribe();
    this._render();
  }

  disconnectedCallback(): void {
    this.binding?.dispose();
    this.binding = undefined;
  }

  private _subscribe(): void {
    if (this.form === undefined || this.nodeId === null) return;
    this.binding?.dispose();
    this.binding = createNodeBinding(this.form, this.nodeId, () => this._render());
  }

  /**
   * Renders one subschema node: pre-renders structural children as jsf-node
   * elements, then delegates to the widget registry. Structural nodes pass
   * pre-rendered children; leaf nodes pass the data slice.
   */
  private _render(): void {
    const form = this.form;
    if (form === undefined || this.nodeId === null) return;
    const engine = form.engine;
    const node = findNodeById(engine.getTree(), this.nodeId);
    if (node === undefined) {
      throw new Error(`json-subschema-form: unknown node id '${this.nodeId}'`);
    }
    const value = getPointer(engine.peek(), node.pointer);
    const errors = engine.getErrors().filter((error) => error.nodeId === this.nodeId);
    const onChange = (next: unknown) => engine.change(node.pointer, next);
    const operations = bindArrayOperations(engine, node.pointer);

    // Teardown first: removing the old widget subtree disposes every
    // descendant node binding through disconnectedCallback.
    this.replaceChildren();

    // UISchema `hidden`: render-only. The node keeps validating and its
    // data keeps flowing through the engine; only the rendering is skipped.
    if (node.ui.hidden === true) return;

    if (node.kind === "options") {
      const visible = (node.options ?? []).filter((option) => option.ui.hidden !== true);
      const children = visible.map((option) => createNodeElement(form, option.id));
      // The widget maps node.options against children by index, so it
      // receives a read-only view without the hidden branches.
      const visibleNode = visible.length === (node.options ?? []).length ? node : { ...node, options: visible };
      const widget = form.widgetRegistry.options ?? form.widgetRegistry.group;
      this.append(widget({ node: visibleNode, value, errors, onChange, children }));
      return;
    }

    if (node.kind === "array") {
      const items = Array.isArray(value) ? (value as unknown[]) : [];
      const renderItem = (index: number): HTMLElement | null => {
        const itemNode = node.itemNode;
        if (itemNode === undefined || itemNode.ui.kind !== "field") return null;
        const widget = form.widgetRegistry[itemNode.ui.widget] ?? form.widgetRegistry.text;
        const itemPointer = `${node.pointer}/${index}`;
        return widget({
          node: itemNode,
          value: items[index],
          errors: errors.filter((error) => error.pointer === itemPointer),
          onChange: (itemValue: unknown) => {
            const next = [...items];
            next[index] = itemValue;
            onChange(next);
          },
        });
      };
      this.append(
        form.widgetRegistry.array({
          node,
          value,
          errors,
          onChange,
          operations,
          itemNode: node.itemNode,
          renderItem,
        }),
      );
      return;
    }

    if (node.kind === "object") {
      const children = node.children
        .filter((child) => child.ui.hidden !== true)
        .map((child) => createNodeElement(form, child.id));
      this.append(form.widgetRegistry.group({ node, value, errors, onChange, children }));
      return;
    }

    const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
    const widget = form.widgetRegistry[widgetName] ?? form.widgetRegistry.text;
    this.append(widget({ node, value, errors, onChange }));
  }
}

/** Creates a wired jsf-node element (context travels as a property). */
function createNodeElement(form: JsfFormElement, nodeId: string): JsfNodeElement {
  const element = document.createElement("jsf-node") as JsfNodeElement;
  element.form = form;
  element.nodeId = nodeId;
  return element;
}

/**
 * Defines the custom elements. Call once before rendering; existing
 * jsf-form/jsf-node elements upgrade automatically.
 */
export function defineJsfElements(): void {
  if (customElements.get("jsf-form") === undefined) customElements.define("jsf-form", JsfFormElement);
  if (customElements.get("jsf-node") === undefined) customElements.define("jsf-node", JsfNodeElement);
}
