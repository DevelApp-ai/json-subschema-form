import type { JsonSchema } from "./types.ts";
import { unescapeToken } from "./pointer.ts";

export class RefResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefResolutionError";
  }
}

export interface RefResolver {
  /** Returns a deep, self-contained copy of `schema` with every $ref inlined. */
  resolve(schema: JsonSchema): JsonSchema;
}

/**
 * Inlines $refs at split time so every emitted subschema is self-contained.
 * Only same-document pointers ("#/...") are supported. Recursive (self-referential)
 * refs throw: inlining them would not terminate, and structural support is a
 * documented M2 design task.
 */
export function createRefResolver(root: JsonSchema): RefResolver {
  const refCache = new Map<string, JsonSchema>();
  const schemaCache = new WeakMap<object, JsonSchema>();

  function resolvePointer(ref: string): JsonSchema {
    const tokens = ref.split("/").slice(1).map(unescapeToken);
    let current: unknown = root;
    for (const token of tokens) {
      if (current === null || typeof current !== "object") {
        throw new RefResolutionError(`Cannot resolve $ref "${ref}": path leaves the document`);
      }
      current = (current as Record<string, unknown>)[token];
    }
    if (current === undefined || current === null) {
      throw new RefResolutionError(`Cannot resolve $ref "${ref}": target not found`);
    }
    return current as JsonSchema;
  }

  function resolve(schema: JsonSchema, stack: readonly string[]): JsonSchema {
    const ref = typeof schema.$ref === "string" ? schema.$ref : undefined;
    if (ref !== undefined && !ref.startsWith("#")) {
      throw new RefResolutionError(`External $ref "${ref}" is not supported at split time`);
    }
    const merged = ref === undefined ? schema : mergeRefTarget(ref, schema, stack);
    const nextStack = ref === undefined ? stack : [...stack, ref];
    return deepResolve(merged, nextStack) as JsonSchema;
  }

  /** 2020-12 semantics: siblings of $ref are merged over the resolved target. */
  function mergeRefTarget(ref: string, schema: JsonSchema, stack: readonly string[]): JsonSchema {
    if (stack.includes(ref)) {
      throw new RefResolutionError(`Recursive $ref "${ref}" is not supported at split time`);
    }
    const target = refCache.get(ref) ?? resolvePointer(ref);
    refCache.set(ref, target);
    const merged: JsonSchema = { ...target };
    for (const [key, value] of Object.entries(schema)) {
      if (key !== "$ref") merged[key] = value;
    }
    return merged;
  }

  function deepResolve(node: unknown, stack: readonly string[]): unknown {
    if (Array.isArray(node)) return node.map((item) => deepResolve(item, stack));
    if (node !== null && typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (typeof obj.$ref === "string") {
        return resolve(obj as JsonSchema, stack);
      }
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(obj)) {
        out[key] = deepResolve(value, stack);
      }
      return out;
    }
    return node;
  }

  return {
    resolve(schema: JsonSchema): JsonSchema {
      const cached = schemaCache.get(schema);
      if (cached !== undefined) return cached;
      const resolved = resolve(schema, []);
      schemaCache.set(schema, resolved);
      return resolved;
    },
  };
}
