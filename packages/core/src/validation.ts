import type { SubschemaNode, ValidationError } from "./types.ts";
import type { RawValidationError, Validator } from "./validator.ts";
import { getPointer, parsePointer } from "./pointer.ts";

export interface ValidationDeps {
  validator: Validator;
}

/** Nodes that participate in tree validation. Option branches and array item templates are excluded: they are covered by their parent's anyOf/oneOf and items evaluation. */
export function* validationNodes(node: SubschemaNode): Generator<SubschemaNode> {
  yield node;
  for (const child of node.children) {
    yield* validationNodes(child);
  }
}

/** Every node, including option branches and the array item template. */
export function* allNodes(node: SubschemaNode): Generator<SubschemaNode> {
  yield node;
  if (node.itemNode !== undefined) yield* allNodes(node.itemNode);
  for (const child of node.children) {
    yield* allNodes(child);
  }
  for (const option of node.options ?? []) {
    yield* allNodes(option);
  }
}

export function findNodeById(tree: SubschemaNode, id: string): SubschemaNode | undefined {
  for (const node of allNodes(tree)) {
    if (node.id === id) return node;
  }
  return undefined;
}

/** Deepest node whose pointer is a token-prefix of `pointer`; structural nodes win ties against option branches. */
export function findOwner(tree: SubschemaNode, pointer: string): SubschemaNode | undefined {
  const tokens = parsePointer(pointer);
  let best: SubschemaNode | undefined;
  let bestLength = -1;
  for (const node of allNodes(tree)) {
    const nodeTokens = parsePointer(node.pointer);
    if (nodeTokens.length > tokens.length) continue;
    const isPrefix = nodeTokens.every((token, index) => token === tokens[index]);
    if (isPrefix && nodeTokens.length > bestLength) {
      best = node;
      bestLength = nodeTokens.length;
    }
  }
  return best;
}

function route(raw: RawValidationError, tree: SubschemaNode): ValidationError {
  const owner = findOwner(tree, raw.pointer);
  return {
    pointer: raw.pointer,
    schemaPath: raw.schemaPath,
    keyword: raw.keyword,
    message: raw.message,
    scope: raw.scope,
    nodeId: owner !== undefined ? owner.id : tree.id,
  };
}

function errorKey(error: ValidationError): string {
  return `${error.pointer}|${error.keyword}|${error.scope}|${error.nodeId}`;
}

/** Parent and child subschemas intentionally overlap; identical errors must appear once. */
function dedupe(errors: ValidationError[]): ValidationError[] {
  const seen = new Set<string>();
  const unique: ValidationError[] = [];
  for (const error of errors) {
    const key = errorKey(error);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(error);
    }
  }
  return unique;
}

/**
 * Validates one node's subschema against its data slice.
 * Absence rule: a node is only validated when its instance location exists.
 * Missing required properties are reported solely by the parent's `required`
 * keyword (and routed to the child node), mirroring `properties` semantics.
 */
export function validateNode(
  deps: ValidationDeps,
  tree: SubschemaNode,
  data: unknown,
  node: SubschemaNode,
): ValidationError[] {
  const instance = getPointer(data, node.pointer);
  if (node.pointer !== "" && instance === undefined) return [];
  const raw = deps.validator.validate(node.schema, instance, node.pointer);
  return raw.map((error) => route(error, tree));
}

/** Validates every structural node and returns deduplicated, routed errors. */
export function validateTree(deps: ValidationDeps, tree: SubschemaNode, data: unknown): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const node of validationNodes(tree)) {
    errors.push(...validateNode(deps, tree, data, node));
  }
  return dedupe(errors);
}
