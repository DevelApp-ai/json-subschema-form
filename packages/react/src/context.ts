import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import type { FormEngine, SubschemaNode, ValidationError } from "@json-subschema-form/core";
import { findNodeById, getPointer } from "@json-subschema-form/core";
import type { ExternalStore } from "./store.ts";
import type { RenderObjectRegistry } from "./types.ts";

export interface FormContextValue {
  engine: FormEngine;
  getNodeStore: (nodeId: string) => ExternalStore;
  widgets: RenderObjectRegistry;
}

export const FormContext = createContext<FormContextValue | null>(null);

export function useFormContext(): FormContextValue {
  const value = useContext(FormContext);
  if (value === null) {
    throw new Error(
      "json-subschema-form: no FormLogic ancestor. Wrap your components in <FormLogic>.",
    );
  }
  return value;
}

export function useEngine(): FormEngine {
  return useFormContext().engine;
}

export interface NodeData {
  node: SubschemaNode;
  /** Live slice of the data document at this node's pointer. */
  value: unknown;
  /** Errors currently routed to this node. */
  errors: ValidationError[];
  onChange: (value: unknown) => void;
}

/**
 * The per-node binding: subscribes to this node's store via
 * useSyncExternalStore and returns the node, its slice, errors, and change
 * function. No schema parsing, validation, or data mutation happens here.
 */
export function useNodeData(nodeId: string): NodeData {
  const { engine, getNodeStore } = useFormContext();
  const store = getNodeStore(nodeId);
  // The version counter doubles as the server snapshot: it is a pure read.
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const node = findNodeById(engine.getTree(), nodeId);
  if (node === undefined) {
    throw new Error(`json-subschema-form: unknown node id '${nodeId}'`);
  }
  const value = getPointer(engine.peek(), node.pointer);
  const errors = engine.getErrors().filter((error) => error.nodeId === nodeId);
  const onChange = useCallback(
    (next: unknown) => engine.change(node.pointer, next),
    [engine, node.pointer],
  );
  return { node, value, errors, onChange };
}
