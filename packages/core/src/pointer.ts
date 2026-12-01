/** RFC 6901 JSON Pointer helpers used by the engine's data store. */

export function escapeToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

export function unescapeToken(token: string): string {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

/** "" and "/" both denote the whole document. */
export function parsePointer(pointer: string): string[] {
  if (pointer === "" || pointer === "/") return [];
  const withoutSlash = pointer.startsWith("/") ? pointer.slice(1) : pointer;
  return withoutSlash.split("/").map(unescapeToken);
}

export function getPointer(data: unknown, pointer: string): unknown {
  let current: unknown = data;
  for (const token of parsePointer(pointer)) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}

export function setPointer(data: unknown, pointer: string, value: unknown): unknown {
  return setTokens(data, parsePointer(pointer), value);
}

function isIndexToken(token: string): boolean {
  return /^(0|[1-9][0-9]*)$/.test(token);
}

function setTokens(node: unknown, tokens: string[], value: unknown): unknown {
  const [token, ...rest] = tokens;
  if (token === undefined) return value;
  const copy = containerCopy(node, token);
  if (rest.length === 0) {
    (copy as Record<string, unknown>)[token] = value;
    return copy;
  }
  const child = node !== null && typeof node === "object" ? (node as Record<string, unknown>)[token] : undefined;
  (copy as Record<string, unknown>)[token] = setTokens(child, rest, value);
  return copy;
}

/**
 * Structural copy of `node` before mutation. Missing containers are created:
 * an index token yields an array, anything else an object. This lets
 * change("/hobbies/0", x) build { hobbies: [x] } from an empty document.
 */
function containerCopy(node: unknown, token: string): unknown {
  if (node === null || typeof node !== "object") {
    return isIndexToken(token) ? [] : {};
  }
  return Array.isArray(node) ? [...(node as unknown[])] : { ...(node as Record<string, unknown>) };
}
