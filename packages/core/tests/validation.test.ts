import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "../src/index.ts";
import type { EngineEvent, JsonSchema } from "../src/index.ts";

describe("validation orchestration", () => {
  it("deduplicates errors reported by parent and child subschemas", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const engine = createFormEngine(schema, { a: 42 });
    const errors = engine.validateAll();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "type");
    assert.equal(errors[0].nodeId, "/a");
    assert.equal(errors[0].scope, "local");
  });

  it("does not report absent optional locations; required handles absence", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { a: { type: "string" }, b: { type: "string" } },
      required: ["b"],
    };
    const engine = createFormEngine(schema, { a: "x" });
    const errors = engine.validateAll();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "required");
    assert.equal(errors[0].pointer, "/b");
    assert.equal(errors[0].scope, "local");
  });

  it("validateNode targets one node and updates the error store", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const engine = createFormEngine(schema, { a: 42 });
    const errors = engine.validateNode("/a");
    assert.equal(errors.length, 1);
    assert.equal(engine.getErrors().length, 1);
  });

  it("absent locations produce no node errors", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const engine = createFormEngine(schema, {});
    assert.equal(engine.validateNode("/a").length, 0);
  });

  it("unknown node ids validate nothing", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const engine = createFormEngine(schema, { a: "x" });
    assert.equal(engine.validateNode("/nope").length, 0);
  });
});

describe("cross-node rules", () => {
  it("if/then spanning fields is scoped parent and routed to the owning node", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { country: { type: "string" }, region: { type: "string" } },
      if: { properties: { country: { const: "US" } } },
      then: { required: ["region"] },
    };
    const engine = createFormEngine(schema, { country: "US" });
    const errors = engine.validateAll();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "required");
    assert.equal(errors[0].scope, "parent");
    assert.equal(errors[0].pointer, "/region");
    assert.equal(errors[0].nodeId, "/region");
  });

  it("dependentRequired reports the missing dependent at its own location", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { billingAddress: { type: "string" }, billingName: { type: "string" } },
      dependentRequired: { billingAddress: ["billingName"] },
    };
    const engine = createFormEngine(schema, { billingAddress: "Main 1" });
    const errors = engine.validateAll();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "dependentRequired");
    assert.equal(errors[0].pointer, "/billingName");
    assert.equal(errors[0].scope, "parent");
  });

  it("array items validate against the array node and route to it", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { hobbies: { type: "array", items: { type: "string" } } },
    };
    const engine = createFormEngine(schema, { hobbies: ["chess", 42] });
    const errors = engine.validateAll();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].keyword, "type");
    assert.equal(errors[0].pointer, "/hobbies/1");
    assert.equal(errors[0].nodeId, "/hobbies");
  });
});

describe("submit flow", () => {
  it("blocks submit with errors and returns them", () => {
    const schema: JsonSchema = {
      type: "object",
      required: ["a"],
      properties: { a: { type: "string" } },
    };
    const engine = createFormEngine(schema, {});
    const events: string[] = [];
    engine.subscribe((event) => events.push(event.type));
    const result = engine.submit();
    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);
    assert.ok(events.includes("submitBlocked"));
  });

  it("succeeds and returns a data snapshot", () => {
    const schema: JsonSchema = { type: "object", properties: { a: { type: "string" } } };
    const engine = createFormEngine(schema, { a: "x" });
    const events: string[] = [];
    engine.subscribe((event) => events.push(event.type));
    const result = engine.submit();
    assert.equal(result.ok, true);
    assert.deepStrictEqual(result.data, { a: "x" });
    assert.ok(events.includes("submitSucceeded"));
  });
});

describe("change auto-validates the owning node", () => {
  it("emits nodeValidated and errorsUpdated with the owning node's errors", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { age: { type: "integer", minimum: 0 } },
    };
    const engine = createFormEngine(schema, {});
    const seen: EngineEvent[] = [];
    engine.subscribe((event) => seen.push(event));
    engine.change("/age", -5);
    const validated = seen.filter((event) => event.type === "nodeValidated");
    assert.equal(validated.length, 1);
    assert.equal((validated[0] as { nodeId: string }).nodeId, "/age");
    assert.equal((validated[0] as { errors: unknown[] }).errors.length, 1);
    assert.ok(seen.some((event) => event.type === "errorsUpdated"));
  });

  it("change without an owning node still emits nodeChanged", () => {
    const schema: JsonSchema = { type: "object", properties: {} };
    const engine = createFormEngine(schema, {});
    const events: string[] = [];
    engine.subscribe((event) => {
      if (event.type === "nodeChanged") events.push(event.pointer);
    });
    engine.change("/ghost/leaf", "x");
    assert.deepStrictEqual(events, ["/ghost/leaf"]);
  });
});
