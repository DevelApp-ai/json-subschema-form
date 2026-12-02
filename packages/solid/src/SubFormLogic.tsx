import { createEffect, createMemo, createSignal, useContext, type JSX } from "solid-js";
import { Dynamic } from "solid-js/web";
import { findNodeById, getPointer } from "@json-subschema-form/core";
import { bindArrayOperations } from "./adapter.ts";
import { FormContext, type FormContextValue } from "./context.ts";
import type { RenderObject } from "./types.ts";

/**
 * Renders one subschema node: subscribes per node through the core's store
 * factory (version counter feeding a signal), then delegates entirely to
 * the RenderObject registry. Structural nodes pass pre-rendered
 * SubFormLogic JSX; leaf nodes pass the data slice. No schema parsing,
 * validation, or data mutation happens here. Port of the React adapter's
 * SubFormLogic.
 */
export function SubFormLogic(props: { nodeId: string }): JSX.Element {
  const formContext = useContext(FormContext);
  if (formContext === null) {
    throw new Error(
      "json-subschema-form: no FormLogic ancestor. Wrap your components in <FormLogic>.",
    );
  }

  // The version counter is the per-node store snapshot: every store
  // notification bumps it, and the view memo re-renders this node.
  const [version, setVersion] = createSignal(0);
  createEffect(() => {
    // Re-runs when the engine is rebuilt (new getNodeStore factory) or the
    // node id changes; the returned unsubscriber doubles as the cleanup.
    const store = formContext().getNodeStore(props.nodeId);
    setVersion(store.getVersion());
    return store.subscribe(() => setVersion(store.getVersion()));
  });

  // A single memo over the version keeps the port 1:1 with the React
  // component body: each store notification recomputes the node slice and
  // re-mounts this node's widget subtree.
  const view = createMemo<JSX.Element>(() => {
    void version();
    const context: FormContextValue = formContext();
    const node = findNodeById(context.engine.getTree(), props.nodeId);
    if (node === undefined) {
      throw new Error(`json-subschema-form: unknown node id '${props.nodeId}'`);
    }
    const value = getPointer(context.engine.peek(), node.pointer);
    const errors = context.engine.getErrors().filter((error) => error.nodeId === props.nodeId);
    const onChange = (next: unknown) => context.engine.change(node.pointer, next);
    const operations = bindArrayOperations(context.engine, node.pointer);

    // UISchema `hidden`: render-only. The node keeps validating and its data
    // keeps flowing through the engine; only the rendering is skipped.
    if (node.ui.hidden === true) return null;

    if (node.kind === "options") {
      const visible = (node.options ?? []).filter((option) => option.ui.hidden !== true);
      const children = visible.map((option) => <SubFormLogic nodeId={option.id} />);
      // The widget maps node.options against children by index, so it
      // receives a read-only view without the hidden branches.
      const visibleNode = visible.length === (node.options ?? []).length ? node : { ...node, options: visible };
      const widget: RenderObject = context.widgets.options ?? context.widgets.group;
      return (
        <Dynamic component={widget} node={visibleNode} value={value} errors={errors} onChange={onChange}>
          {children}
        </Dynamic>
      );
    }

    if (node.kind === "array") {
      const items = Array.isArray(value) ? (value as unknown[]) : [];
      const renderItem = (index: number): JSX.Element => {
        const itemNode = node.itemNode;
        if (itemNode === undefined || itemNode.ui.kind !== "field") return null;
        const itemWidget: RenderObject = context.widgets[itemNode.ui.widget] ?? context.widgets.text;
        const itemPointer = `${node.pointer}/${index}`;
        return (
          <Dynamic
            component={itemWidget}
            node={itemNode}
            value={items[index]}
            errors={errors.filter((error) => error.pointer === itemPointer)}
            onChange={(itemValue: unknown) => {
              const next = [...items];
              next[index] = itemValue;
              onChange(next);
            }}
          />
        );
      };
      return (
        <Dynamic
          component={context.widgets.array}
          node={node}
          value={value}
          errors={errors}
          onChange={onChange}
          operations={operations}
          itemNode={node.itemNode}
          renderItem={renderItem}
        />
      );
    }

    if (node.kind === "object") {
      const children = node.children
        .filter((child) => child.ui.hidden !== true)
        .map((child) => <SubFormLogic nodeId={child.id} />);
      return (
        <Dynamic component={context.widgets.group} node={node} value={value} errors={errors} onChange={onChange}>
          {children}
        </Dynamic>
      );
    }

    const widgetName = node.ui.kind === "field" ? node.ui.widget : "text";
    const widget: RenderObject = context.widgets[widgetName] ?? context.widgets.text;
    return <Dynamic component={widget} node={node} value={value} errors={errors} onChange={onChange} />;
  });

  // The memo is the component's accessor: Solid tracks a returned function
  // as a reactive expression in the parent's insertion point.
  return view as unknown as JSX.Element;
}
