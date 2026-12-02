import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "@json-subschema-form/core";
import {
  bindArrayOperations,
  defaultItemValue,
  mergeWidgetRegistry,
} from "../src/adapter.ts";
import type { JsonSchema, SubschemaNode } from "@json-subschema-form/core";

/**
 * Angular-free adapter logic: the node store lives in the core (moved per the
 * M4 decision), so these tests cover the registry merge, the default item
 * value, and the bound array operations. The component bindings are exercised by
 * the typecheck and the demo build.
 */
const arraySchema: JsonSchema = {
  type: "object",
  properties: {
    tags: { type: "array", items: { type: "string" } },
    nums: { type: "array", items: { type: "integer" } },
  },
};

function itemNodeOf(engine: ReturnType<typeof createFormEngine>, pointer: string): SubschemaNode | undefined {
  const owner = engine.getTree().children.find((child) => child.pointer === pointer);
  return owner?.itemNode;
}

describe("mergeWidgetRegistry", () => {
  it("returns a copy of the defaults without overrides", () => {
    const defaults = { text: 1, group: 2 } as Record<string, unknown>;
    const merged = mergeWidgetRegistry(defaults);
    assert.deepEqual(merged, defaults);
    assert.notEqual(merged, defaults, "the merged registry is a new object");
  });

  it("overrides only the named entries", () => {
    const merged = mergeWidgetRegistry({ text: 1, group: 2 }, { text: 3 });
    assert.deepEqual(merged, { text: 3, group: 2 });
  });
});

describe("defaultItemValue", () => {
  it("maps the template kind to a default, like the engine's addItem", () => {
    const engine = createFormEngine(arraySchema, {});
    assert.equal(defaultItemValue(itemNodeOf(engine, "/tags")), "");
    assert.equal(defaultItemValue(itemNodeOf(engine, "/nums")), 0);
    assert.equal(defaultItemValue(undefined), "");
  });
});

describe("bindArrayOperations", () => {
  it("binds the M7 engine ops to the node's pointer", () => {
    const engine = createFormEngine(arraySchema, { tags: ["a", "b"] });
    const operations = bindArrayOperations(engine, "/tags");
    operations.addItem(0, "z");
    assert.deepEqual(engine.getData(), { tags: ["z", "a", "b"] });
    operations.removeItem(1);
    assert.deepEqual(engine.getData(), { tags: ["z", "b"] });
    operations.moveItem(0, 1);
    assert.deepEqual(engine.getData(), { tags: ["b", "z"] });
  });
});
