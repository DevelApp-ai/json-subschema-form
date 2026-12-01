import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "@json-subschema-form/core";
import {
  createNodeStoreFactory,
  errorSignature,
  pointerWithin,
} from "../src/store.ts";

describe("pointerWithin", () => {
  it("root covers every pointer", () => {
    assert.ok(pointerWithin("", "/a/b"));
    assert.ok(pointerWithin("", ""));
  });

  it("nodes cover their subtree, not siblings", () => {
    assert.ok(pointerWithin("/a", "/a"));
    assert.ok(pointerWithin("/a", "/a/b"));
    assert.ok(!pointerWithin("/a", "/ab"));
    assert.ok(!pointerWithin("/a", "/b"));
  });
});

describe("errorSignature", () => {
  it("is order-insensitive and covers pointer, keyword, scope", () => {
    const a = [
      { pointer: "/x", keyword: "type", scope: "local" },
      { pointer: "/y", keyword: "required", scope: "parent" },
    ];
    const b = [
      { pointer: "/y", keyword: "required", scope: "parent" },
      { pointer: "/x", keyword: "type", scope: "local" },
    ];
    assert.equal(errorSignature(a), errorSignature(b));
    assert.notEqual(errorSignature(a), errorSignature([a[0]]));
  });
});

describe("node stores", () => {
  it("bump only for events concerning the node", () => {
    const engine = createFormEngine({
      type: "object",
      properties: { a: { type: "string" }, b: { type: "string" } },
      required: ["a"],
    });
    const getNodeStore = createNodeStoreFactory(engine);
    const storeA = getNodeStore("/a");
    const storeB = getNodeStore("/b");

    engine.change("/a", "x"); // nodeChanged + nodeValidated for /a
    assert.ok(storeA.getVersion() >= 1, "owning node store bumped");
    assert.equal(storeB.getVersion(), 0, "sibling store untouched");

    engine.change("/b", "y");
    const versionA = storeA.getVersion();
    assert.ok(storeB.getVersion() >= 1, "second node store bumped");
    assert.equal(storeA.getVersion(), versionA, "first store untouched by sibling change");
  });

  it("bump when the node's error set changes", () => {
    const engine = createFormEngine({
      type: "object",
      properties: { age: { type: "integer", minimum: 0 } },
    });
    const store = createNodeStoreFactory(engine)("/age");
    assert.equal(store.getVersion(), 0);

    engine.change("/age", -1); // nodeChanged + nodeValidated(age)
    engine.validateAll(); // errorsUpdated: /age now has an error
    assert.ok(store.getVersion() >= 2, "store bumped for the node's errors");

    engine.change("/age", 5); // error disappears
    engine.validateAll();
    const versionAfterRecovery = store.getVersion();
    engine.validateAll(); // identical error set: no bump
    assert.equal(store.getVersion(), versionAfterRecovery);
  });

  it("cache one store per node id", () => {
    const engine = createFormEngine({ type: "object", properties: { a: { type: "string" } } });
    const getNodeStore = createNodeStoreFactory(engine);
    assert.strictEqual(getNodeStore("/a"), getNodeStore("/a"));
    assert.notStrictEqual(getNodeStore("/a"), getNodeStore(""));
  });

  it("subscribe returns an unsubscribe function", () => {
    const engine = createFormEngine({ type: "object", properties: { a: { type: "string" } } });
    const store = createNodeStoreFactory(engine)("/a");
    const calls: number[] = [];
    const unsubscribe = store.subscribe(() => calls.push(1));
    engine.change("/a", "x");
    const callsAfterFirstChange = calls.length;
    unsubscribe();
    engine.change("/a", "y");
    assert.ok(callsAfterFirstChange >= 1, "listener notified while subscribed");
    assert.equal(calls.length, callsAfterFirstChange, "no notifications after unsubscribe");
  });
});
