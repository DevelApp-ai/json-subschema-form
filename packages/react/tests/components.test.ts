/**
 * Component smoke tests. These run in CI (react/react-dom are devDependencies);
 * the local sandbox cannot install npm packages, so the interactive React
 * Canvas demo with the same code is the local verification.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { FormLogic, useEngine } from "../src/index.ts";
import { SubFormLogic } from "../src/index.ts";

function SubmitProbe(): string {
  const engine = useEngine();
  return createElement("button", { type: "button", onClick: () => engine.submit() }, "submit");
}

describe("FormLogic rendering", () => {
  it("renders a flat object with labels, required markers, and inputs", () => {
    const html = renderToString(
      createElement(FormLogic, {
        schema: {
          type: "object",
          title: "Person",
          properties: { name: { type: "string" }, role: { enum: ["admin", "user"] } },
          required: ["name"],
        },
      }),
    );
    assert.ok(html.includes("Person"));
    assert.ok(html.includes("name *"));
    assert.ok(html.includes('type="text"'));
    assert.ok(html.includes('<option value="admin">'));
  });

  it("renders options branches and nested groups", () => {
    const html = renderToString(
      createElement(FormLogic, {
        schema: {
          type: "object",
          properties: {
            payment: {
              anyOf: [
                { type: "object", title: "Card", properties: { cardNumber: { type: "string" } } },
                { type: "string", title: "PayPal email" },
              ],
            },
          },
        },
      }),
    );
    assert.ok(html.includes("Card"));
    assert.ok(html.includes("PayPal email"));
    assert.ok(html.includes("cardNumber"));
  });

  it("renders children after the form tree (submit button via useEngine)", () => {
    const html = renderToString(
      createElement(
        FormLogic,
        { schema: { type: "object", properties: { a: { type: "string" } } } },
        createElement(SubmitProbe),
      ),
    );
    assert.ok(html.includes("submit"));
  });

  it("SubFormLogic throws outside a FormLogic provider", () => {
    assert.throws(() => renderToString(createElement(SubFormLogic, { nodeId: "" })), /FormLogic/);
  });
});
