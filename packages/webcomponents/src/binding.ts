import type { ExternalStore } from "@json-subschema-form/core";

/**
 * The engine binding, kept DOM-free so it runs under plain node --test:
 * subscribe to a node's store through the core's factory, notify on every
 * store notification, resubscribe when the target changes (an engine
 * rebuild swaps the store factory under the same form), and dispose
 * exactly once.
 */

/** Anything that can hand out per-node stores; the jsf-form element implements this. */
export interface BindingTarget {
  getNodeStore: (nodeId: string) => ExternalStore;
}

export interface NodeBinding {
  /** Resubscribes (the target may have swapped its store factory). */
  rebind(): void;
  /** Unsubscribes; safe to call more than once. */
  dispose(): void;
}

/**
 * Subscribes `notify` to the node's store and returns a binding handle.
 * The target may be given directly or as a thunk (re-read on every
 * rebind, so an engine rebuild is a rebind away). The caller owns the
 * initial render: the store only notifies on changes.
 */
export function createNodeBinding(
  target: BindingTarget | (() => BindingTarget),
  nodeId: string,
  notify: () => void,
): NodeBinding {
  const resolve = (): BindingTarget => (typeof target === "function" ? target() : target);
  let unsubscribe: (() => void) | undefined;
  const bind = (): void => {
    unsubscribe?.();
    unsubscribe = resolve().getNodeStore(nodeId).subscribe(notify);
  };
  bind();
  return {
    rebind: bind,
    dispose: () => {
      unsubscribe?.();
      unsubscribe = undefined;
    },
  };
}
