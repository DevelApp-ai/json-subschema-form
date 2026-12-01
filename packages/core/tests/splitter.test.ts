import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createFormEngine,
  getPointer,
  RefResolutionError,
  setPointer,
  splitRoot,
} from "../src/index.ts";
import type { JsonSchema } from "../src/index.ts";

describe("ref resolution", () => {
  it("merges sibling keywords over the $ref target (2020-12 semantics)", () => {
    const schema: JsonSchema = {
      $defs: { base: { type: "string", title: "Base", description: "target" } },
      properties: { value: { $ref: "#/$defs/base", description: "sibling wins" } },
    };
    const value = splitRoot(schema).children[0];
    assert.equal(value.schema.title, "Base");
    assert.equal(value.schema.description, "sibling wins");
  });

  it("rejects external refs at split time", () => {
    const schema: JsonSchema = {
      properties: { a: { $ref: "https://example.com/schema.json" } },
    };
    assert.throws(() => splitRoot(schema), RefResolutionError);
  });

  it("rejects recursive refs at split time", () => {
    const schema: JsonSchema = {
      $defs: { node: { type: "object", properties: { next: { $ref: "#/$defs/node" } } } },
      properties: { root: { $ref: "#/$defs/node" } },
    };
    assert.throws(() => splitRoot(schema), RefResolutionError);
  });

  it("inlines the same $ref twice without shared mutable state", () => {
    const schema: JsonSchema = {
      $defs: { address: { type: "object", properties: { street: { type: "string" } } } },
      properties: { a: { $ref: "#/$defs/address" }, b: { $ref: "#/$defs/address" } },
    };
    const [a, b] = splitRoot(schema).children;
    assert.notStrictEqual(a.schema, b.schema);
    a.schema.properties = { hijacked: { type: "string" } };
    assert.equal(b.schema.properties?.street.type, "string");
  });
});

describe("pointer handling", () => {
  it("escapes property names containing / and ~", () => {
    const tree = splitRoot({
      properties: { "a/b": { type: "string" }, "c~d": { type: "number" } },
    });
    assert.deepStrictEqual(tree.children.map((child) => child.pointer), ["/a~1b", "/c~0d"]);
  });

  it("setPointer creates intermediate containers and arrays", () => {
    const data = setPointer({}, "/hobbies/0", "chess");
    assert.deepStrictEqual(data, { hobbies: ["chess"] });
    assert.equal(getPointer(data, "/hobbies/0"), "chess");
  });

  it("setPointer replaces the whole document at the root pointer", () => {
    assert.deepStrictEqual(setPointer({ old: true }, "", { fresh: true }), { fresh: true });
    assert.deepStrictEqual(setPointer({ old: true }, "/", { fresh: true }), { fresh: true });
  });

  it("setPointer does not mutate the previous data state", () => {
    const before = { a: { b: 1 } };
    const after = setPointer(before, "/a/b", 2);
    assert.equal(before.a.b, 1);
    assert.equal((after as { a: { b: number } }).a.b, 2);
  });
});

describe("memoization", () => {
  it("returns the same tree instance for the same root schema object", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    assert.strictEqual(splitRoot(schema), splitRoot(schema));
  });

  it("returns a different tree for a different root schema object", () => {
    const a: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const b: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    assert.notStrictEqual(splitRoot(a), splitRoot(b));
  });
});

describe("draft-07 compatibility", () => {
  it("treats an items array as positional prefixItems", () => {
    const tree = splitRoot({
      properties: { pair: { type: "array", items: [{ type: "string" }, { type: "integer" }] } },
    });
    const pair = tree.children[0];
    assert.deepStrictEqual(pair.children.map((child) => child.pointer), ["/pair/0", "/pair/1"]);
    assert.ok(pair.itemNode === undefined, "tuple arrays have no homogeneous item template");
  });
});

describe("raw data access", () => {
  it("peek returns the internal reference without cloning", () => {
    const engine = createFormEngine({ properties: { a: { type: "string" } } }, { a: "x" });
    assert.strictEqual(engine.peek(), engine.peek());
    assert.notStrictEqual(engine.peek(), engine.getData());
  });

  it("peek reflects change() with immutable structural sharing", () => {
    const engine = createFormEngine(
      { properties: { a: { type: "string" }, b: { type: "string" } } },
      { a: "x", b: "y" },
    );
    const before = engine.peek() as Record<string, unknown>;
    engine.change("/a", "z");
    const after = engine.peek() as Record<string, unknown>;
    assert.notStrictEqual(after, before);
    assert.equal(after.a, "z");
    assert.strictEqual(after.b, before.b, "untouched slices keep identity");
  });
});

describe("engine events", () => {
  it("emits nodeChanged on change and supports unsubscribe", () => {
    const engine = createFormEngine({ properties: { a: { type: "string" } } });
    const events: string[] = [];
    const unsubscribe = engine.subscribe((event) => {
      if (event.type === "nodeChanged") events.push(event.pointer);
    });
    engine.change("/a", "x");
    unsubscribe();
    engine.change("/a", "y");
    assert.deepStrictEqual(events, ["/a"]);
    assert.deepStrictEqual(engine.getData(), { a: "y" });
  });

  it("getData returns a copy, not the internal state", () => {
    const engine = createFormEngine({ properties: { a: { type: "string" } } }, { a: "x" });
    const snapshot = engine.getData() as Record<string, unknown>;
    snapshot.a = "mutated";
    assert.deepStrictEqual(engine.getData(), { a: "x" });
  });
});
