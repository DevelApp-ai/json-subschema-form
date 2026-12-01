import type { EngineEvent, FormEngine, JsonSchema, SubschemaNode } from "./types.ts";
import { splitRoot } from "./splitter.ts";
import { setPointer } from "./pointer.ts";

export interface CreateEngineOptions {
  /**
   * Custom UISchema overrides. The format is deliberately not consumed yet:
   * override semantics are defined together with the adapters in M3
   * (D0 decision #1 in ARCHITECTURE.md).
   */
  uiSchema?: Record<string, unknown>;
}

/**
 * Creates a form engine. The engine owns the data document as the single
 * source of truth; components render slices and report changes by pointer.
 */
export function createFormEngine(
  schema: JsonSchema,
  initialData: unknown = {},
  _options: CreateEngineOptions = {},
): FormEngine {
  const tree: SubschemaNode = splitRoot(schema);
  let data: unknown = initialData;
  const listeners = new Set<(event: EngineEvent) => void>();

  function emit(event: EngineEvent): void {
    for (const listener of [...listeners]) listener(event);
  }

  return {
    getTree() {
      return tree;
    },
    getData() {
      return structuredClone(data);
    },
    change(pointer: string, value: unknown) {
      data = setPointer(data, pointer, value);
      emit({ type: "nodeChanged", pointer });
    },
    subscribe(listener: (event: EngineEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
