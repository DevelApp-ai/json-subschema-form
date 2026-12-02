import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFormEngine } from "../src/index.ts";
import type { JsonSchema, ValidationError } from "../src/index.ts";
import { loadFixtures } from "../../fixtures/src/index.ts";
import { projectTree } from "./treeProjection.ts";

/**
 * The shared conformance suite. The same JSON files will be consumed by the
 * C# xUnit runner (M5): if an engine change alters any projected tree, error
 * set, or submit result, it must be justified here and mirrored there.
 */
const fixtures = loadFixtures();

/** Stable error projection for fixtures: no messages (implementation-specific text). */
function projectErrors(errors: ValidationError[]): Array<Record<string, string>> {
  return errors
    .map((error) => ({
      pointer: error.pointer,
      nodeId: error.nodeId,
      keyword: error.keyword,
      scope: error.scope,
    }))
    .sort(
      (a, b) =>
        a.pointer.localeCompare(b.pointer) ||
        a.keyword.localeCompare(b.keyword) ||
        a.scope.localeCompare(b.scope) ||
        a.nodeId.localeCompare(b.nodeId),
    );
}

describe("splitter conformance fixtures", () => {
  it("the shared suite loads", () => {
    assert.ok(fixtures.length >= 8, "expected at least 8 fixtures");
    const names = fixtures.map((fixture) => fixture.name);
    assert.equal(new Set(names).size, names.length, "fixture names must be unique");
  });

  for (const fixture of fixtures) {
    it(fixture.name, () => {
      const engine = createFormEngine(fixture.schema as JsonSchema, fixture.initialData, {
        uiSchema: fixture.uiSchema ?? undefined,
      });
      assert.deepStrictEqual(
        projectTree(engine.getTree()),
        fixture.expect.tree,
        `${fixture.name}: projected tree`,
      );
      const stepErrors = fixture.expect.stepErrors ?? [];
      (fixture.steps ?? []).forEach((step, index) => {
        if ("op" in step) {
          // Fixture format v2: dedicated array operations (M7).
          if (step.op === "addItem") {
            engine.addItem(step.pointer, step.index, step.value);
          } else if (step.op === "removeItem") {
            engine.removeItem(step.pointer, step.index ?? -1);
          } else {
            engine.moveItem(step.pointer, step.from ?? -1, step.to ?? -1);
          }
        } else {
          engine.change(step.change, step.value);
        }
        if (stepErrors[index] !== undefined) {
          assert.deepStrictEqual(
            projectErrors(engine.validateAll()),
            stepErrors[index],
            `${fixture.name}: errors after step ${index} (${JSON.stringify(step)})`,
          );
        }
      });
      if (fixture.expect.dataAfter !== undefined) {
        assert.deepStrictEqual(
          engine.getData(),
          fixture.expect.dataAfter,
          `${fixture.name}: data after steps`,
        );
      }
      if (fixture.expect.submitResult !== undefined) {
        const result = engine.submit();
        assert.equal(
          result.ok,
          fixture.expect.submitResult.ok,
          `${fixture.name}: submit result`,
        );
      }
    });
  }
});
