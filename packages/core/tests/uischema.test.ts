import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coerceUiRule, createFormEngine, splitRoot } from "../src/index.ts";
import type { JsonSchema, SubschemaNode } from "../src/index.ts";

/**
 * UISchema suite: the post-pass that refines generated UINodes with
 * pointer-keyed, render-only rules. Contract under test:
 * - rules refine ui + labels + child order, nothing else;
 * - validation, data, and submit are never affected (fixture 016 pins that too);
 * - raw JSON input is coerced, never trusted;
 * - memoization is keyed on (schema, uiSchema) identity pairs.
 */

function findById(node: SubschemaNode, id: string): SubschemaNode | undefined {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findById(child, id);
    if (found !== undefined) return found;
  }
  for (const option of node.options ?? []) {
    const found = findById(option, id);
    if (found !== undefined) return found;
  }
  if (node.itemNode !== undefined) return findById(node.itemNode, id);
  return undefined;
}

const personSchema: JsonSchema = {
  type: "object",
  title: "Person",
  properties: {
    name: { type: "string", title: "Name" },
    age: { type: "integer", minimum: 0 },
    role: { enum: ["admin", "user"], title: "Role" },
  },
  required: ["name"],
};

describe("UISchema rule coercion", () => {
  it("keeps well-formed rules", () => {
    assert.deepStrictEqual(coerceUiRule({ widget: "text", hidden: true, order: -1 }), {
      widget: "text",
      hidden: true,
      order: -1,
    });
  });

  it("drops malformed entries and wrong-typed values", () => {
    assert.deepStrictEqual(coerceUiRule("nope"), {});
    assert.deepStrictEqual(coerceUiRule(null), {});
    assert.deepStrictEqual(coerceUiRule([1, 2]), {});
    assert.deepStrictEqual(coerceUiRule({ widget: 42, order: "first", hidden: "yes" }), {});
  });
});

describe("UISchema application", () => {
  it("leaves schema-generated trees untouched without rules", () => {
    const tree = splitRoot(personSchema);
    const age = findById(tree, "/age");
    assert.ok(age !== undefined && age.ui.kind === "field");
    assert.equal(age.ui.widget, "number");
    assert.ok(!("hidden" in age.ui), "no hidden key without a rule");
    assert.ok(!("placeholder" in age.ui), "no placeholder key without a rule");
  });

  it("overrides widget, label, placeholder, help, and classNames", () => {
    const engine = createFormEngine(personSchema, {}, {
      uiSchema: {
        "/age": {
          widget: "text",
          label: "Your age",
          placeholder: "e.g. 42",
          help: "Text widget; still validates as integer.",
          classNames: "age-field",
        },
      },
    });
    const age = findById(engine.getTree(), "/age");
    assert.ok(age !== undefined && age.ui.kind === "field");
    assert.equal(age.ui.widget, "text");
    assert.equal(age.label, "Your age");
    assert.equal(age.ui.label, "Your age");
    assert.equal(age.ui.placeholder, "e.g. 42");
    assert.equal(age.ui.help, "Text widget; still validates as integer.");
    assert.equal(age.ui.classNames, "age-field");
  });

  it("hides nodes without touching validation, data, or submit", () => {
    const engine = createFormEngine(personSchema, {}, {
      uiSchema: { "/name": { hidden: true }, "/age": { hidden: true } },
    });
    const name = findById(engine.getTree(), "/name");
    assert.equal(name?.ui.hidden, true);
    // Render-only: the hidden required field still blocks submit.
    const result = engine.submit();
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.keyword === "required" && error.pointer === "/name"));
    // Data flows through hidden fields exactly as before.
    engine.change("/age", 7);
    assert.deepStrictEqual(engine.getData(), { age: 7 });
  });

  it("orders group children stably by weight (ties keep schema order)", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: {
        a: { type: "string" },
        b: { type: "string" },
        c: { type: "string" },
        d: { type: "string" },
      },
    };
    const tree = splitRoot(schema, { "/d": { order: -1 }, "/c": { order: 5 } });
    assert.deepStrictEqual(
      tree.children.map((child) => child.id),
      ["/d", "/a", "/b", "/c"],
    );
    // The group's ui.children view matches the node order.
    assert.ok(tree.ui.kind === "group");
    assert.deepStrictEqual(
      tree.ui.children.map((child) => child.kind),
      ["field", "field", "field", "field"],
    );
  });

  it("reaches anyOf branches with pointer#i keys and branch fields with pointers", () => {
    const checkoutSchema: JsonSchema = {
      type: "object",
      properties: {
        payment: {
          anyOf: [
            { type: "object", title: "Card", properties: { cardNumber: { type: "string" } }, required: ["cardNumber"] },
            { type: "string", title: "PayPal email" },
          ],
        },
      },
    };
    const tree = splitRoot(checkoutSchema, {
      "/payment#0": { label: "Credit or debit card" },
      "/payment/cardNumber": { label: "Card number" },
      "/payment#1": { hidden: true },
    });
    const options = findById(tree, "/payment");
    assert.equal(options?.kind, "options");
    assert.equal(options?.options?.[0].label, "Credit or debit card");
    assert.equal(options?.options?.[0].children[0].label, "Card number");
    assert.equal(options?.options?.[1].ui.hidden, true);
  });

  it("applies the root key to the root node", () => {
    const tree = splitRoot(personSchema, { "": { label: "Employee" } });
    assert.equal(tree.label, "Employee");
    assert.ok(tree.ui.kind === "group");
    assert.equal(tree.ui.label, "Employee");
  });

  it("ignores unknown pointers, unknown keys, and malformed entries", () => {
    const tree = splitRoot(personSchema, {
      "/does/not/exist": { label: "ghost" },
      "/age": { "ui:options": { wide: true }, widget: 42, label: "Your age" },
      "/role": "malformed",
    });
    const age = findById(tree, "/age");
    assert.ok(age !== undefined && age.label === "Your age");
    assert.ok(age !== undefined && age.ui.kind === "field" && age.ui.widget === "number");
    assert.equal(findById(tree, "/role")?.label, "Role");
  });

  it("refines array item templates via the /- pointer", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: { tags: { type: "array", items: { type: "string" } } },
    };
    const tree = splitRoot(schema, { "/tags/-": { placeholder: "add a tag", help: "One per line." } });
    const itemNode = findById(tree, "/tags")?.itemNode;
    assert.ok(itemNode !== undefined && itemNode.ui.kind === "field");
    assert.equal(itemNode.ui.placeholder, "add a tag");
    assert.equal(itemNode.ui.help, "One per line.");
  });

  it("never reorders option branches (order applies to group children only)", () => {
    const schema: JsonSchema = {
      type: "object",
      properties: {
        payment: {
          anyOf: [
            { type: "object", title: "Card" },
            { type: "string", title: "PayPal email" },
          ],
        },
      },
    };
    const tree = splitRoot(schema, { "/payment#1": { order: -100 } });
    assert.deepStrictEqual(
      findById(tree, "/payment")?.options?.map((option) => option.id),
      ["/payment#0", "/payment#1"],
    );
  });
});

describe("UISchema memoization", () => {
  it("keys trees on (schema, uiSchema) identity pairs", () => {
    const uiA = { "/age": { widget: "text" } };
    const uiB = { "/age": { widget: "number" } };
    const treeNone = splitRoot(personSchema);
    const treeA1 = splitRoot(personSchema, uiA);
    const treeA2 = splitRoot(personSchema, uiA);
    const treeB = splitRoot(personSchema, uiB);

    assert.equal(treeA1, treeA2, "same schema + same uiSchema object = same tree");
    assert.notEqual(treeNone, treeA1);
    assert.notEqual(treeA1, treeB);
    const ageA = findById(treeA1, "/age");
    const ageB = findById(treeB, "/age");
    const ageNone = findById(treeNone, "/age");
    assert.ok(ageA !== undefined && ageA.ui.kind === "field" && ageA.ui.widget === "text");
    assert.ok(ageB !== undefined && ageB.ui.kind === "field" && ageB.ui.widget === "number");
    assert.ok(ageNone !== undefined && ageNone.ui.kind === "field" && ageNone.ui.widget === "number");
  });
});
