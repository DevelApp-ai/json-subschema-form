import type {
  EngineEvent,
  FormEngine,
  JsonSchema,
  SubschemaNode,
  SubmitResult,
  ValidationError,
} from "./types.ts";
import { splitRoot } from "./splitter.ts";
import { setPointer } from "./pointer.ts";
import { createBuiltInValidator } from "./validator.ts";
import type { Validator } from "./validator.ts";
import {
  findNodeById,
  findOwner,
  validateNode as validateNodeAgainstTree,
  validateTree,
  type ValidationDeps,
} from "./validation.ts";

export interface CreateEngineOptions {
  /**
   * UISchema: node id (JSON Pointer, `pointer#i` for option branches, "" for
   * the root) to render-only rule. Applied at split time by the core, so
   * every adapter (and the C# port) sees identical UINodes. Never affects
   * validation, data, or submit. See UiRule for the rule vocabulary.
   */
  uiSchema?: Record<string, unknown>;
  /** Custom validation backend. Defaults to the built-in subset validator. */
  validator?: Validator;
}

/**
 * Creates a form engine. The engine owns the data document as the single
 * source of truth; components render slices and report changes by pointer.
 * change() validates the owning node; validateAll()/submit() cover the whole
 * tree including cross-node rules.
 */
export function createFormEngine(
  schema: JsonSchema,
  initialData: unknown = {},
  options: CreateEngineOptions = {},
): FormEngine {
  const tree: SubschemaNode = splitRoot(schema, options.uiSchema);
  const deps: ValidationDeps = { validator: options.validator ?? createBuiltInValidator() };
  let data: unknown = initialData;
  const listeners = new Set<(event: EngineEvent) => void>();
  const errorStore = new Map<string, ValidationError[]>();

  function emit(event: EngineEvent): void {
    for (const listener of [...listeners]) listener(event);
  }

  function accumulatedErrors(): ValidationError[] {
    const flat: ValidationError[] = [];
    for (const errors of errorStore.values()) flat.push(...errors);
    return flat;
  }

  function validateNode(nodeId: string): ValidationError[] {
    const node = findNodeById(tree, nodeId);
    if (node === undefined) return [];
    const errors = validateNodeAgainstTree(deps, tree, data, node);
    errorStore.set(node.id, errors);
    emit({ type: "nodeValidated", nodeId: node.id, errors });
    emit({ type: "errorsUpdated", errors: accumulatedErrors() });
    return errors;
  }

  function validateAll(): ValidationError[] {
    const errors = validateTree(deps, tree, data);
    errorStore.clear();
    for (const error of errors) {
      const bucket = errorStore.get(error.nodeId) ?? [];
      bucket.push(error);
      errorStore.set(error.nodeId, bucket);
    }
    emit({ type: "errorsUpdated", errors });
    return errors;
  }

  function submit(): SubmitResult {
    const errors = validateAll();
    if (errors.length > 0) {
      emit({ type: "submitBlocked", errors });
      return { ok: false, errors };
    }
    const snapshot = structuredClone(data);
    emit({ type: "submitSucceeded", data: snapshot });
    return { ok: true, errors: [], data: snapshot };
  }

  return {
    getTree() {
      return tree;
    },
    getData() {
      return structuredClone(data);
    },
    peek() {
      return data;
    },
    change(pointer: string, value: unknown) {
      data = setPointer(data, pointer, value);
      emit({ type: "nodeChanged", pointer });
      const owner = findOwner(tree, pointer);
      if (owner !== undefined) {
        validateNode(owner.id);
      }
    },
    subscribe(listener: (event: EngineEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    validateNode,
    validateAll,
    submit,
    getErrors() {
      return accumulatedErrors();
    },
  };
}
