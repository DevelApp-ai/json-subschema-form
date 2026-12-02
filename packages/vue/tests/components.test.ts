/**
 * Component smoke tests. These run in CI (vue is a devDependency); the local
 * sandbox cannot install npm packages, so the vue-free store tests plus the
 * demo app in CI cover local verification.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { FormLogic, SubFormLogic, useEngine } from "../src/index.ts";

const SubmitProbe = defineComponent({
  setup() {
    const engine = useEngine();
    return () =>
      h(
        "button",
        { type: "button", onClick: () => engine.submit() },
        "submit",
      );
  },
});

function render(vnode: ReturnType<typeof h>): Promise<string> {
  return renderToString(createSSRApp({ render: () => vnode }));
}

describe("FormLogic rendering", () => {
  it("renders a flat object with labels, required markers, and inputs", async () => {
    const html = await render(
      h(FormLogic, {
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

  it("renders options branches and nested groups", async () => {
    const html = await render(
      h(FormLogic, {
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

  it("renders slot content after the form tree (submit button via useEngine)", async () => {
    const html = await render(
      h(
        FormLogic,
        { schema: { type: "object", properties: { a: { type: "string" } } } },
        { default: () => [h(SubmitProbe)] },
      ),
    );
    assert.ok(html.includes("submit"));
  });

  it("SubFormLogic throws outside a FormLogic provider", async () => {
    await assert.rejects(
      render(h(SubFormLogic, { nodeId: "" })),
      /FormLogic/,
    );
  });

  it("renders array items with M7 per-item controls and the add button", async () => {
    const html = await render(
      h(FormLogic, {
        schema: { type: "object", properties: { tags: { type: "array", items: { type: "string" } } } },
        initialData: { tags: ["a", "b"] },
      }),
    );
    assert.ok(html.includes("jsf-array"));
    assert.ok(html.includes("jsf-add"));
    assert.equal(
      (html.match(/jsf-item-controls/g) ?? []).length,
      2,
      "one controls block per item",
    );
    assert.equal((html.match(/jsf-remove/g) ?? []).length, 2);
    assert.equal((html.match(/jsf-move-up/g) ?? []).length, 2);
    assert.equal((html.match(/jsf-move-down/g) ?? []).length, 2);
  });
});

describe("UISchema rendering", () => {
  it("renders placeholder, help, and classNames rules", async () => {
    const html = await render(
      h(FormLogic, {
        schema: { type: "object", properties: { name: { type: "string" } } },
        uiSchema: {
          "/name": { placeholder: "Full name", help: "As it should appear.", classNames: "wide" },
        },
      }),
    );
    assert.ok(html.includes('placeholder="Full name"'));
    assert.ok(html.includes("As it should appear."));
    assert.ok(html.includes("jsf-help"));
    assert.ok(html.includes("wide"));
  });

  it("overrides widgets and labels", async () => {
    const html = await render(
      h(FormLogic, {
        schema: { type: "object", properties: { role: { enum: ["admin", "user"] } } },
        uiSchema: { "/role": { widget: "text", label: "User role" } },
      }),
    );
    assert.ok(html.includes("User role"));
    assert.ok(!html.includes("<option"), "enum field renders the overridden text widget");
    assert.ok(html.includes('type="text"'));
  });

  it("skips hidden fields, hidden children, and hidden branches", async () => {
    const html = await render(
      h(FormLogic, {
        schema: {
          type: "object",
          properties: {
            secret: { type: "string", title: "Secret" },
            profile: {
              type: "object",
              title: "Profile",
              properties: { nickname: { type: "string" }, internalId: { type: "string" } },
            },
            payment: {
              anyOf: [{ type: "string", title: "Card" }, { type: "string", title: "PayPal" }],
            },
          },
        },
        uiSchema: {
          "/secret": { hidden: true },
          "/profile/internalId": { hidden: true },
          "/payment#1": { hidden: true },
        },
      }),
    );
    assert.ok(!html.includes("Secret"));
    assert.ok(!html.includes("internalId"));
    assert.ok(!html.includes("PayPal"));
    assert.ok(html.includes("Card"));
    assert.ok(html.includes("nickname"));
  });

  it("renders group children in UISchema order", async () => {
    const html = await render(
      h(FormLogic, {
        schema: {
          type: "object",
          properties: { a: { type: "string", title: "Alpha" }, b: { type: "string", title: "Beta" } },
        },
        uiSchema: { "/b": { order: -1 } },
      }),
    );
    assert.ok(html.indexOf("Beta") < html.indexOf("Alpha"));
  });
});
