import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "../src/index.ts";
import type { JsonSchema } from "../src/index.ts";
import { loadFixtures } from "../../fixtures/src/index.ts";
import { projectTree } from "./treeProjection.ts";

/**
 * The shared conformance suite. The same JSON files will be consumed by the
 * C# xUnit runner (M5): if an engine change alters any projected tree or data
 * result, it must be justified here and mirrored there.
 */
const fixtures = loadFixtures();

describe("splitter conformance fixtures", () => {
  it("the shared suite loads", () => {
    assert.ok(fixtures.length >= 8, "expected at least 8 fixtures");
    const names = fixtures.map((fixture) => fixture.name);
    assert.equal(new Set(names).size, names.length, "fixture names must be unique");
  });

  for (const fixture of fixtures) {
    it(fixture.name, () => {
      const engine = createFormEngine(fixture.schema as JsonSchema, fixture.initialData);
      assert.deepStrictEqual(
        projectTree(engine.getTree()),
        fixture.expect.tree,
        `${fixture.name}: projected tree`,
      );
      for (const step of fixture.steps ?? []) {
        engine.change(step.change, step.value);
      }
      if (fixture.expect.dataAfter !== undefined) {
        assert.deepStrictEqual(
          engine.getData(),
          fixture.expect.dataAfter,
          `${fixture.name}: data after steps`,
        );
      }
    });
  }
});
