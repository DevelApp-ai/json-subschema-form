import {
  computed,
  getCurrentScope,
  inject,
  onScopeDispose,
  ref,
  type ComputedRef,
  type InjectionKey,
  type ShallowRef,
} from "vue";
import type { FormEngine, SubschemaNode, ValidationError } from "@json-subschema-form/core";
import { findNodeById, getPointer } from "@json-subschema-form/core";
import { createNodeStoreFactory } from "@json-subschema-form/core";
import type { ExternalStore } from "@json-subschema-form/core";
import type { RenderObjectRegistry, ArrayOperations } from "./types.ts";

/** Provided by FormLogic; injected by every composable below. */
export interface FormContextValue {
  engine: FormEngine;
  getNodeStore: (nodeId: string) => ExternalStore;
  widgets: RenderObjectRegistry;
}

/**
 * The context travels as a shallowRef so a rebuilt engine (new schema
 * identity) reaches consumers that set up after the rebuild; FormLogic
 * remounts its subtree against the new engine.
 */
export type FormContext = ShallowRef<FormContextValue>;

export const FormContextKey: InjectionKey<FormContext> = Symbol("json-subschema-form");

export function useFormContext(): FormContextValue {
  const context = inject(FormContextKey);
  if (context === undefined) {
    throw new Error(
      "json-subschema-form: no FormLogic ancestor. Wrap your components in <FormLogic>.",
    );
  }
  return context.value;
}

export function useEngine(): FormEngine {
  return useFormContext().engine;
}

export interface NodeData {
  node: SubschemaNode;
  /** Live slice of the data document at this node's pointer. */
  value: ComputedRef<unknown>;
  /** Errors currently routed to this node. */
  errors: ComputedRef<ValidationError[]>;
  onChange: (value: unknown) => void;
  /** Array operations bound to this node's pointer (M7). */
  operations: ArrayOperations;
}

/**
 * The per-node binding: mirrors the React adapter's useNodeData, but the
 * node store's version counter feeds a Vue ref so computed slices and error
 * lists re-evaluate only when an event concerns this node's subtree.
 */
export function useNodeData(nodeId: string): NodeData {
  const { engine, getNodeStore } = useFormContext();
  const store = getNodeStore(nodeId);

  const version = ref(store.getVersion());
  const unsubscribe = store.subscribe(() => {
    version.value = store.getVersion();
  });
  if (getCurrentScope() !== undefined) {
    onScopeDispose(unsubscribe);
  }

  const node = findNodeById(engine.getTree(), nodeId);
  if (node === undefined) {
    throw new Error(`json-subschema-form: unknown node id '${nodeId}'`);
  }

  const value = computed(() => {
    void version.value;
    return getPointer(engine.peek(), node.pointer);
  });
  const errors = computed(() => {
    void version.value;
    return engine.getErrors().filter((error) => error.nodeId === nodeId);
  });
  const onChange = (next: unknown): void => {
    engine.change(node.pointer, next);
  };
  const operations: ArrayOperations = {
    addItem: (index, value) => engine.addItem(node.pointer, index, value),
    removeItem: (index) => engine.removeItem(node.pointer, index),
    moveItem: (from, to) => engine.moveItem(node.pointer, from, to),
  };
  return { node, value, errors, onChange, operations };
}

/** Convenience for FormLogic.ts: builds the provided context value. */
export function buildFormContextValue(
  engine: FormEngine,
  widgets: RenderObjectRegistry,
): FormContextValue {
  return {
    engine,
    getNodeStore: createNodeStoreFactory(engine),
    widgets,
  };
}
