import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "../src/index.ts";
import type { EngineEvent, JsonSchema } from "../src/index.ts";

/**
 * M7: dedicated array operations. These tests pin the semantics the 018
 * fixture replays through both conformance runners (TS core and C# port):
 * defaults from the item template kind, insert clamping, no-op bounds, and
 * the change()-equivalent event + owner validation contract.
 */
const arraySchema: JsonSchema = {
  type: "object",
  properties: {
    tags: { type: "array", items: { type: "string" } },
    nums: { type: "array", items: { type: "integer" } },
    flags: { type: "array", items: { type: "boolean" } },
    groups: { type: "array", items: { type: "object" } },
    lists: { type: "array", items: { type: "array" } },
    pairs: { type: "array", items: { type: "integer" }, minItems: 2 },
  },
};

function engineWith(initialData: unknown = {}) {
  const engine = createFormEngine(arraySchema, initialData);
  const events: EngineEvent[] = [];
  engine.subscribe((event) => events.push(event));
  return { engine, events };
}

describe("addItem", () => {
  it("appends the item template default for every kind", () => {
    const { engine } = engineWith();
    engine.addItem("/tags");
    engine.addItem("/nums");
    engine.addItem("/flags");
    engine.addItem("/groups");
    engine.addItem("/lists");
    assert.deepEqual(engine.getData(), {
      tags: [""],
      nums: [0],
      flags: [false],
      groups: [{}],
      lists: [[]],
    });
  });

  it("inserts an explicit value at an index and clamps out-of-range indexes", () => {
    const { engine } = engineWith({ tags: ["a", "b"] });
    engine.addItem("/tags", 0, "z");
    assert.deepEqual(engine.getData(), { tags: ["z", "a", "b"] });
    engine.addItem("/tags", 99, "end");
    assert.deepEqual(engine.getData(), { tags: ["z", "a", "b", "end"] });
    engine.addItem("/tags", -5, "front");
    assert.deepEqual(engine.getData(), { tags: ["front", "z", "a", "b", "end"] });
  });

  it("creates a missing array, but a JSON null location is a no-op", () => {
    const { engine } = engineWith();
    engine.addItem("/tags", undefined, "x");
    assert.deepEqual(engine.getData(), { tags: ["x"] });

    const nullAt = engineWith({ tags: null });
    nullAt.engine.addItem("/tags", undefined, "x");
    assert.deepEqual(nullAt.engine.getData(), { tags: null });
  });

  it("emits nodeChanged for the array and validates the owning node", () => {
    const { engine, events } = engineWith({ pairs: [1, 2] });
    engine.addItem("/pairs", undefined, 3);
    assert.ok(events.some((event) => event.type === "nodeChanged" && event.pointer === "/pairs"));
    assert.ok(events.some((event) => event.type === "errorsUpdated"));
    assert.deepEqual(engine.getErrors(), []);
  });
});

describe("removeItem", () => {
  it("removes the item at the index", () => {
    const { engine } = engineWith({ tags: ["a", "b", "c"] });
    engine.removeItem("/tags", 1);
    assert.deepEqual(engine.getData(), { tags: ["a", "c"] });
  });

  it("is a no-op when out of range or the location is not an array", () => {
    const { engine } = engineWith({ tags: ["a"] });
    engine.removeItem("/tags", 5);
    engine.removeItem("/tags", -1);
    assert.deepEqual(engine.getData(), { tags: ["a"] });
    engine.removeItem("/missing", 0);
    assert.deepEqual(engine.getData(), { tags: ["a"] });
  });

  it("surfaces the owning node's validation error like change()", () => {
    const { engine } = engineWith({ pairs: [1, 2] });
    engine.removeItem("/pairs", 1);
    const errors = engine.getErrors();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "minItems");
    assert.equal(errors[0].pointer, "/pairs");
    assert.equal(errors[0].scope, "local");
  });
});

describe("moveItem", () => {
  it("moves an item forward and backward", () => {
    const { engine } = engineWith({ tags: ["a", "b", "c"] });
    engine.moveItem("/tags", 0, 2);
    assert.deepEqual(engine.getData(), { tags: ["b", "c", "a"] });
    engine.moveItem("/tags", 2, 0);
    assert.deepEqual(engine.getData(), { tags: ["a", "b", "c"] });
  });

  it("is a no-op when out of range or from equals to", () => {
    const { engine } = engineWith({ tags: ["a", "b"] });
    engine.moveItem("/tags", 0, 0);
    engine.moveItem("/tags", -1, 0);
    engine.moveItem("/tags", 0, 9);
    assert.deepEqual(engine.getData(), { tags: ["a", "b"] });
  });
});
