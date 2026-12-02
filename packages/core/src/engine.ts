import type {
  EngineEvent,
  FormEngine,
  JsonSchema,
  SubschemaNode,
  SubmitResult,
  ValidationError,
} from "./types.ts";
import { splitRoot } from "./splitter.ts";
import { getPointer, setPointer } from "./pointer.ts";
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

  /**
   * Default value for one array item, derived from the item template's
   * kind. Same mapping as the adapters' defaultItemValue; pinned by the
   * 018 fixture so the TS core and the C# port agree.
   */
  function defaultItemValue(itemNode: SubschemaNode | undefined): unknown {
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
   * Shared tail of the array operations: writes the new array, emits
   * nodeChanged, and validates the owning node, exactly like change().
   */
  function applyArrayMutation(
    pointer: string,
    items: unknown[] | undefined,
  ): void {
    if (items === undefined) return; // no-op
    data = setPointer(data, pointer, items);
    emit({ type: "nodeChanged", pointer });
    const owner = findOwner(tree, pointer);
    if (owner !== undefined) {
      validateNode(owner.id);
    }
  }

  /** Current array items at the pointer, or undefined when the op is a no-op. */
  function currentArray(pointer: string, create: boolean): unknown[] | undefined {
    const current = getPointer(data, pointer);
    if (current === undefined) {
      return create ? [] : undefined;
    }
    return Array.isArray(current) ? [...current] : undefined;
  }

  function addItem(pointer: string, index?: number, value?: unknown): void {
    const items = currentArray(pointer, true);
    if (items === undefined) return;
    const owner = findOwner(tree, pointer);
    const item = value !== undefined ? value : defaultItemValue(owner?.itemNode);
    const at = index === undefined ? items.length : Math.min(Math.max(index, 0), items.length);
    items.splice(at, 0, item);
    applyArrayMutation(pointer, items);
  }

  function removeItem(pointer: string, index: number): void {
    const items = currentArray(pointer, false);
    if (items === undefined || index < 0 || index >= items.length) return;
    items.splice(index, 1);
    applyArrayMutation(pointer, items);
  }

  function moveItem(pointer: string, from: number, to: number): void {
    const items = currentArray(pointer, false);
    if (
      items === undefined ||
      from < 0 || from >= items.length ||
      to < 0 || to >= items.length ||
      from === to
    ) {
      return;
    }
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    applyArrayMutation(pointer, items);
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
    addItem,
    removeItem,
    moveItem,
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
