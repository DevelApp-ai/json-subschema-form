import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fixtureNames, loadFixtures } from "../src/index.ts";

describe("shared fixture suite", () => {
  it("every fixture parses and has a unique name and tree expectation", () => {
    const fixtures = loadFixtures();
    assert.ok(fixtures.length >= 8, "expected at least 8 fixtures");
    const names = fixtures.map((fixture) => fixture.name);
    assert.equal(new Set(names).size, names.length, "fixture names must be unique");
    for (const fixture of fixtures) {
      assert.ok(fixture.name.length > 0, "fixture needs a name");
      assert.ok(fixture.expect && typeof fixture.expect.tree === "object", `${fixture.name}: missing expect.tree`);
    }
  });

  it("fixtureNames and loadFixtures agree on count and are file-name ordered", () => {
    const names = fixtureNames();
    const fixtures = loadFixtures();
    assert.equal(names.length, fixtures.length);
    assert.deepStrictEqual(names, [...names].sort());
  });
});
