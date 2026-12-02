import type { EngineEvent, FormEngine } from "./types.ts";

/**
 * The node-scoped external store shared by every adapter (React's
 * useSyncExternalStore, Vue's ref-fed computeds, Svelte's $state counters).
 * Framework-free by design: a version counter that bumps when an engine
 * event concerns this node's subtree. Landed here per the M4 decision when
 * the third adapter needed it; testable under plain node --test.
 */
export interface ExternalStore {
  subscribe(listener: () => void): () => void;
  getVersion(): number;
}

/** True when `pointer` lies inside the subtree of `nodePointer` ("" is the root). */
export function pointerWithin(nodePointer: string, pointer: string): boolean {
  if (nodePointer === "") return true;
  return pointer === nodePointer || pointer.startsWith(`${nodePointer}/`);
}

export function errorSignature(errors: { pointer: string; keyword: string; scope: string }[]): string {
  return errors
    .map((error) => `${error.pointer}:${error.keyword}:${error.scope}`)
    .sort()
    .join("|");
}

/** One node-scoped store. Re-renders on: changes inside the subtree, validations of this node or descendants, error-set changes. */
function buildNodeStore(engine: FormEngine, nodeId: string): ExternalStore {
  let version = 0;
  let signature = "";
  const listeners = new Set<() => void>();
  const notify = (): void => {
    version += 1;
    for (const listener of [...listeners]) listener();
  };
  engine.subscribe((event: EngineEvent) => {
    if (event.type === "nodeChanged" && pointerWithin(nodeId, event.pointer)) {
      notify();
      return;
    }
    if (
      event.type === "nodeValidated" &&
      (event.nodeId === nodeId || event.nodeId.startsWith(`${nodeId}/`))
    ) {
      notify();
      return;
    }
    if (event.type === "errorsUpdated") {
      const next = errorSignature(
        event.errors.filter((error) => error.nodeId === nodeId),
      );
      if (next !== signature) {
        signature = next;
        notify();
      }
    }
  });
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getVersion() {
      return version;
    },
  };
}

/** Cached per node id for the lifetime of the engine. */
export function createNodeStoreFactory(
  engine: FormEngine,
): (nodeId: string) => ExternalStore {
  const stores = new Map<string, ExternalStore>();
  return (nodeId: string): ExternalStore => {
    const existing = stores.get(nodeId);
    if (existing !== undefined) return existing;
    const store = buildNodeStore(engine, nodeId);
    stores.set(nodeId, store);
    return store;
  };
}
