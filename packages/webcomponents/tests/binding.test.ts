import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine, createNodeStoreFactory } from "@json-subschema-form/core";
import { createNodeBinding, type BindingTarget } from "../src/binding.ts";
import type { FormEngine, JsonSchema } from "@json-subschema-form/core";

/**
 * The engine binding module runs without a DOM: a real engine plus the
 * core's node-store factory drive it end to end, the same stores the
 * custom elements subscribe through.
 */
const schema: JsonSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    age: { type: "integer" },
  },
  required: ["name"],
};

function targetOf(engine: FormEngine): BindingTarget {
  return { getNodeStore: createNodeStoreFactory(engine) };
}

function nodeIdOf(engine: FormEngine, pointer: string): string {
  const node = engine.getTree().children.find((child) => child.pointer === pointer);
  if (node === undefined) throw new Error(`no node at ${pointer}`);
  return node.id;
}

describe("createNodeBinding", () => {
  it("notifies on changes within the bound node's subtree", () => {
    const engine = createFormEngine(schema, { name: "a" });
    const nameId = nodeIdOf(engine, "/name");
    let calls = 0;
    const binding = createNodeBinding(targetOf(engine), nameId, () => {
      calls += 1;
    });
    engine.change("/name", "b");
    assert.ok(calls >= 1, "the store notification reached the binding");
    binding.dispose();
    const afterDispose = calls;
    engine.change("/name", "c");
    assert.equal(calls, afterDispose, "dispose stops the notifications");
    // Dispose is idempotent.
    binding.dispose();
  });

  it("does not notify for changes outside the bound subtree", () => {
    const engine = createFormEngine(schema, { name: "a", age: 1 });
    const nameId = nodeIdOf(engine, "/name");
    let calls = 0;
    const binding = createNodeBinding(targetOf(engine), nameId, () => {
      calls += 1;
    });
    engine.change("/age", 2);
    assert.equal(calls, 0, "a sibling change does not notify the name binding");
    binding.dispose();
  });

  it("rebinds to a fresh target after an engine rebuild", () => {
    const first = createFormEngine(schema, { name: "a" });
    const nameId = nodeIdOf(first, "/name");
    let calls = 0;
    const notify = (): void => {
      calls += 1;
    };
    // A thunk target is re-read on every rebind, so an engine rebuild
    // (a new store factory) is one rebind away.
    let current: BindingTarget = targetOf(first);
    const binding = createNodeBinding(() => current, nameId, notify);
    first.change("/name", "b");
    assert.ok(calls >= 1);

    // Engine rebuild: a new engine/store identity for the same node id.
    const second = createFormEngine(schema, { name: "x" });
    const callsBeforeRebind = calls;
    second.change("/name", "y");
    assert.equal(calls, callsBeforeRebind, "the old binding no longer fires");

    current = targetOf(second);
    binding.rebind();
    second.change("/name", "z");
    assert.ok(calls > callsBeforeRebind, "the rebound binding fires again");
    binding.dispose();
  });
});
