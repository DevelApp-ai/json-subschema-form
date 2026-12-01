import type { JsonSchema } from "./types.ts";
import { escapeToken } from "./pointer.ts";

export type ValidationScope = "local" | "parent";

/** Error before routing; the orchestrator adds the owning nodeId. */
export interface RawValidationError {
  /** Instance location (JSON Pointer, RFC 6901). */
  pointer: string;
  /** Keyword location in the schema, e.g. /properties/age/minimum. */
  schemaPath: string;
  keyword: string;
  message: string;
  scope: ValidationScope;
}

export interface Validator {
  validate(schema: JsonSchema, data: unknown, instancePointer: string): RawValidationError[];
}

/**
 * Built-in JSON Schema validator covering the pragmatic subset exercised by
 * the shared conformance fixtures: type, enum, const, required,
 * properties/patternProperties/additionalProperties, min/maxProperties,
 * items/prefixItems, min/maxItems, uniqueItems, minLength/maxLength/pattern,
 * numeric comparisons, multipleOf, allOf/anyOf/oneOf/not, if/then/else,
 * dependentRequired/dependentSchemas.
 *
 * Schemas must be $ref-free when they reach the validator: the splitter
 * resolves refs at split time. Errors from composition keywords
 * (allOf, if/then/else, anyOf/oneOf failure, not, dependent*) are scoped
 * "parent"; everything applied directly to an instance location is "local".
 */
export function createBuiltInValidator(): Validator {
  return {
    validate(schema: JsonSchema, data: unknown, instancePointer: string): RawValidationError[] {
      const errors: RawValidationError[] = [];
      check(schema, data, instancePointer, "", "local", errors);
      return errors;
    },
  };
}

function isValid(schema: JsonSchema, data: unknown, pointer: string): boolean {
  const scratch: RawValidationError[] = [];
  check(schema, data, pointer, "", "local", scratch);
  return scratch.length === 0;
}

function check(
  schema: unknown,
  data: unknown,
  pointer: string,
  schemaPath: string,
  scope: ValidationScope,
  errors: RawValidationError[],
): void {
  if (schema === null || typeof schema !== "object" || Array.isArray(schema)) return;
  const s = schema as JsonSchema;

  // Composition keywords: their sub-errors are "parent"-scoped because they
  // depend on more than the immediate instance location.
  if (Array.isArray(s.allOf)) {
    s.allOf.forEach((sub, index) =>
      check(sub, data, pointer, `${schemaPath}/allOf/${index}`, "parent", errors),
    );
  }
  if (s.if !== undefined && (s.then !== undefined || s.else !== undefined)) {
    const holds = isValid(s.if, data, pointer);
    const branch = holds ? s.then : s.else;
    if (branch !== undefined) {
      check(branch, data, pointer, `${schemaPath}/${holds ? "then" : "else"}`, "parent", errors);
    }
  }
  if (Array.isArray(s.anyOf) && !s.anyOf.some((sub) => isValid(sub, data, pointer))) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/anyOf`,
      keyword: "anyOf",
      message: "must match a schema in anyOf",
      scope: "parent",
    });
  }
  if (Array.isArray(s.oneOf)) {
    const matches = s.oneOf.filter((sub) => isValid(sub, data, pointer)).length;
    if (matches !== 1) {
      errors.push({
        pointer,
        schemaPath: `${schemaPath}/oneOf`,
        keyword: "oneOf",
        message: `must match exactly one schema in oneOf (${matches} matched)`,
        scope: "parent",
      });
    }
  }
  if (s.not !== undefined && isValid(s.not, data, pointer)) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/not`,
      keyword: "not",
      message: "must not match the schema in not",
      scope: "parent",
    });
  }

  if (s.const !== undefined && !deepEqual(data, s.const)) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/const`,
      keyword: "const",
      message: "must be equal to the constant",
      scope,
    });
  }
  if (Array.isArray(s.enum) && !s.enum.some((value) => deepEqual(data, value))) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/enum`,
      keyword: "enum",
      message: "must be equal to one of the allowed values",
      scope,
    });
  }
  if (s.type !== undefined) {
    const types = Array.isArray(s.type) ? s.type : [s.type];
    if (!types.some((type) => matchesType(type, data))) {
      errors.push({
        pointer,
        schemaPath: `${schemaPath}/type`,
        keyword: "type",
        message: `must be ${types.join(" or ")}`,
        scope,
      });
    }
  }

  if (data !== null && typeof data === "object") {
    if (Array.isArray(data)) {
      checkArray(s, data, pointer, schemaPath, scope, errors);
    } else {
      checkObject(s, data as Record<string, unknown>, pointer, schemaPath, scope, errors);
    }
  } else if (typeof data === "string") {
    checkString(s, data, pointer, schemaPath, scope, errors);
  } else if (typeof data === "number") {
    checkNumber(s, data, pointer, schemaPath, scope, errors);
  }
}

function checkObject(
  s: JsonSchema,
  obj: Record<string, unknown>,
  pointer: string,
  schemaPath: string,
  scope: ValidationScope,
  errors: RawValidationError[],
): void {
  if (Array.isArray(s.required)) {
    for (const name of new Set(s.required)) {
      if (!(name in obj)) {
        errors.push({
          pointer: childPointer(pointer, name),
          schemaPath: `${schemaPath}/required`,
          keyword: "required",
          message: `required property '${name}' is missing`,
          scope,
        });
      }
    }
  }
  const keyCount = Object.keys(obj).length;
  if (s.minProperties !== undefined && keyCount < s.minProperties) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/minProperties`,
      keyword: "minProperties",
      message: `must have at least ${s.minProperties} properties`,
      scope,
    });
  }
  if (s.maxProperties !== undefined && keyCount > s.maxProperties) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/maxProperties`,
      keyword: "maxProperties",
      message: `must have at most ${s.maxProperties} properties`,
      scope,
    });
  }

  for (const [name, value] of Object.entries(obj)) {
    const child = childPointer(pointer, name);
    const propertySchema = s.properties?.[name];
    if (propertySchema !== undefined) {
      check(propertySchema, value, child, `${schemaPath}/properties/${name}`, scope, errors);
      continue;
    }
    let patternMatch: { pattern: string; schema: JsonSchema } | undefined;
    if (s.patternProperties !== undefined) {
      for (const [pattern, sub] of Object.entries(s.patternProperties)) {
        if (new RegExp(pattern).test(name)) {
          patternMatch = { pattern, schema: sub };
          break;
        }
      }
    }
    if (patternMatch !== undefined) {
      check(
        patternMatch.schema,
        value,
        child,
        `${schemaPath}/patternProperties/${patternMatch.pattern}`,
        scope,
        errors,
      );
    } else if (s.additionalProperties === false) {
      errors.push({
        pointer: child,
        schemaPath: `${schemaPath}/additionalProperties`,
        keyword: "additionalProperties",
        message: `additional property '${name}' is not allowed`,
        scope,
      });
    } else if (isSchema(s.additionalProperties)) {
      check(s.additionalProperties, value, child, `${schemaPath}/additionalProperties`, scope, errors);
    }
  }

  if (s.dependentRequired !== undefined && isPlainRecord(s.dependentRequired)) {
    for (const [prop, deps] of Object.entries(s.dependentRequired)) {
      if (prop in obj && Array.isArray(deps)) {
        for (const dep of deps) {
          if (!(dep in obj)) {
            errors.push({
              pointer: childPointer(pointer, dep),
              schemaPath: `${schemaPath}/dependentRequired`,
              keyword: "dependentRequired",
              message: `property '${dep}' is required when '${prop}' is present`,
              scope: "parent",
            });
          }
        }
      }
    }
  }
  if (s.dependentSchemas !== undefined && isPlainRecord(s.dependentSchemas)) {
    for (const [prop, sub] of Object.entries(s.dependentSchemas)) {
      if (prop in obj && isSchema(sub)) {
        check(sub, obj, pointer, `${schemaPath}/dependentSchemas/${prop}`, "parent", errors);
      }
    }
  }
}

function checkArray(
  s: JsonSchema,
  arr: unknown[],
  pointer: string,
  schemaPath: string,
  scope: ValidationScope,
  errors: RawValidationError[],
): void {
  // draft-07 tuple form (items as array) is treated as prefixItems.
  const prefix: JsonSchema[] = s.prefixItems ?? (Array.isArray(s.items) ? s.items : []);
  const rest = Array.isArray(s.items) ? undefined : s.items;
  prefix.forEach((sub, index) => {
    if (index < arr.length) {
      check(sub, arr[index], `${pointer}/${index}`, `${schemaPath}/prefixItems/${index}`, scope, errors);
    }
  });
  if (rest !== undefined) {
    for (let index = prefix.length; index < arr.length; index++) {
      check(rest, arr[index], `${pointer}/${index}`, `${schemaPath}/items`, scope, errors);
    }
  }
  if (s.minItems !== undefined && arr.length < s.minItems) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/minItems`,
      keyword: "minItems",
      message: `must have at least ${s.minItems} items`,
      scope,
    });
  }
  if (s.maxItems !== undefined && arr.length > s.maxItems) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/maxItems`,
      keyword: "maxItems",
      message: `must have at most ${s.maxItems} items`,
      scope,
    });
  }
  if (s.uniqueItems === true && !isUnique(arr)) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/uniqueItems`,
      keyword: "uniqueItems",
      message: "must contain unique items",
      scope,
    });
  }
}

function checkString(
  s: JsonSchema,
  value: string,
  pointer: string,
  schemaPath: string,
  scope: ValidationScope,
  errors: RawValidationError[],
): void {
  const length = [...value].length;
  if (s.minLength !== undefined && length < s.minLength) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/minLength`,
      keyword: "minLength",
      message: `must be at least ${s.minLength} characters long`,
      scope,
    });
  }
  if (s.maxLength !== undefined && length > s.maxLength) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/maxLength`,
      keyword: "maxLength",
      message: `must be at most ${s.maxLength} characters long`,
      scope,
    });
  }
  if (typeof s.pattern === "string" && !new RegExp(s.pattern).test(value)) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/pattern`,
      keyword: "pattern",
      message: `must match pattern '${s.pattern}'`,
      scope,
    });
  }
}

function checkNumber(
  s: JsonSchema,
  value: number,
  pointer: string,
  schemaPath: string,
  scope: ValidationScope,
  errors: RawValidationError[],
): void {
  if (s.minimum !== undefined && value < s.minimum) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/minimum`,
      keyword: "minimum",
      message: `must be >= ${s.minimum}`,
      scope,
    });
  }
  if (s.maximum !== undefined && value > s.maximum) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/maximum`,
      keyword: "maximum",
      message: `must be <= ${s.maximum}`,
      scope,
    });
  }
  if (s.exclusiveMinimum !== undefined && value <= s.exclusiveMinimum) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/exclusiveMinimum`,
      keyword: "exclusiveMinimum",
      message: `must be > ${s.exclusiveMinimum}`,
      scope,
    });
  }
  if (s.exclusiveMaximum !== undefined && value >= s.exclusiveMaximum) {
    errors.push({
      pointer,
      schemaPath: `${schemaPath}/exclusiveMaximum`,
      keyword: "exclusiveMaximum",
      message: `must be < ${s.exclusiveMaximum}`,
      scope,
    });
  }
  if (s.multipleOf !== undefined && s.multipleOf > 0) {
    const quotient = value / s.multipleOf;
    if (Math.abs(quotient - Math.round(quotient)) > 1e-9) {
      errors.push({
        pointer,
        schemaPath: `${schemaPath}/multipleOf`,
        keyword: "multipleOf",
        message: `must be a multiple of ${s.multipleOf}`,
        scope,
      });
    }
  }
}

function childPointer(pointer: string, token: string): string {
  return pointer === "" ? `/${escapeToken(token)}` : `${pointer}/${escapeToken(token)}`;
}

function matchesType(type: string, data: unknown): boolean {
  switch (type) {
    case "null":
      return data === null;
    case "boolean":
      return typeof data === "boolean";
    case "object":
      return data !== null && typeof data === "object" && !Array.isArray(data);
    case "array":
      return Array.isArray(data);
    case "number":
      return typeof data === "number";
    case "integer":
      return typeof data === "number" && Number.isInteger(data);
    case "string":
      return typeof data === "string";
    default:
      return false;
  }
}

function isSchema(value: unknown): value is JsonSchema {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUnique(arr: unknown[]): boolean {
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      if (deepEqual(arr[i], arr[j])) return false;
    }
  }
  return true;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== "object") return false;
  const aArray = Array.isArray(a);
  const bArray = Array.isArray(b);
  if (aArray !== bArray) return false;
  if (aArray && bArray) {
    const aa = a as unknown[];
    const bb = b as unknown[];
    return aa.length === bb.length && aa.every((value, index) => deepEqual(value, bb[index]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const aKeys = Object.keys(ao);
  const bKeys = Object.keys(bo);
  return aKeys.length === bKeys.length && aKeys.every((key) => key in bo && deepEqual(ao[key], bo[key]));
}
