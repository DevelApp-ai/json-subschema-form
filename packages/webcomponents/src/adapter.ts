import type { ArrayOperations, SubschemaNode } from "@json-subschema-form/core";

/**
 * DOM-free adapter logic, unit-tested under plain node --test (the same
 * pattern as the Svelte/Solid adapters; the store itself lives in the core).
 */

/**
 * Default value for one array item, derived from the item template's kind.
 * Port of the adapters' defaultItemValue; the engine's addItem() derives the
 * same value, so this only backs the legacy onChange-based fallback path.
 */
export function defaultItemValue(itemNode: SubschemaNode | undefined): unknown {
  switch (itemNode?.kind) {
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return false;
    case "object":
      return {};
    case "array":
      return [];
    case "string":
    default:
      return "";
  }
}

/**
 * Merges consumer widget overrides over a default registry (the same
 * mechanism as the `widgets` property on the other TS adapters).
 */
export function mergeWidgetRegistry<T extends Record<string, unknown>>(
  defaults: T,
  overrides?: Record<string, unknown>,
): T {
  if (overrides === undefined) {
    return { ...defaults };
  }
  return { ...defaults, ...overrides };
}

/** Binds the engine's array operations to a node's pointer (M7 contract). */
export function bindArrayOperations(
  engine: {
    addItem(pointer: string, index?: number, value?: unknown): void;
    removeItem(pointer: string, index: number): void;
    moveItem(pointer: string, from: number, to: number): void;
  },
  pointer: string,
): ArrayOperations {
  return {
    addItem: (index, value) => engine.addItem(pointer, index, value),
    removeItem: (index) => engine.removeItem(pointer, index),
    moveItem: (from, to) => engine.moveItem(pointer, from, to),
  };
}
