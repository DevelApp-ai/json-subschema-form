import { defineJsfElements } from "../../../packages/webcomponents/dist/webcomponents.esm.js";

/**
 * Static demo page for the Web Components adapter: plain JS, no bundler.
 * The module import resolves the package's ES build (esbuild bundle of the
 * adapter plus core) relative to the repo, so any static server works.
 *
 * The demo scenarios are the core fixtures 001 (flat object with required
 * lifting and an enum select), 010 (if/then cross-node rule), and 012
 * (anyOf options node), plus a UISchema showcase exercising the rule
 * vocabulary (widget, label, hidden, order, placeholder, help) and the
 * 018 array-operations fixture. The engine drives them exactly like the
 * fixture replay tests do; this page only renders and submits.
 */

const personSchema = {
  type: "object",
  title: "Person",
  properties: {
    name: { type: "string", title: "Name" },
    age: { type: "integer", minimum: 0 },
    role: { enum: ["admin", "user"], title: "Role" },
  },
  required: ["name"],
};

const accountSchema = {
  type: "object",
  title: "Account",
  properties: {
    country: { type: "string" },
    region: { type: "string" },
  },
  if: { properties: { country: { const: "US" } } },
  then: { required: ["region"] },
};

const checkoutSchema = {
  type: "object",
  title: "Checkout",
  properties: {
    payment: {
      title: "Payment",
      anyOf: [
        {
          type: "object",
          title: "Card",
          properties: { cardNumber: { type: "string" } },
          required: ["cardNumber"],
        },
        { type: "string", title: "PayPal email" },
      ],
    },
  },
};

/** Fixture 015 shape: overrides change rendering, never validation. */
const profileSchema = {
  type: "object",
  title: "Profile",
  properties: {
    fullName: { type: "string", title: "Full name" },
    age: { type: "integer", minimum: 0 },
    role: { enum: ["admin", "user"], title: "Role" },
  },
  required: ["fullName"],
};

const profileUiSchema = {
  "/role": { widget: "text", label: "Role (free text)" },
  "/age": {
    label: "Your age",
    placeholder: "e.g. 42",
    help: "UISchema changes widgets and labels; validation still expects an integer.",
    classNames: "profile-age",
  },
};

/** Fixture 016 shape: order reorders, hidden removes rendering only. */
const addressSchema = {
  type: "object",
  title: "Address",
  properties: {
    street: { type: "string", title: "Street" },
    city: { type: "string", title: "City" },
    zip: { type: "string", title: "Zip" },
    countryCode: { type: "string", title: "Country code" },
  },
  required: ["countryCode"],
};

const addressUiSchema = {
  "/zip": { order: -1 },
  "/countryCode": { hidden: true },
};

/** M7: dedicated array operations scenario (fixture 018 shape). */
const collectionSchema = {
  type: "object",
  title: "Collection",
  required: ["tags"],
  properties: {
    tags: { type: "array", items: { type: "string", title: "Tag" } },
    scores: { type: "array", items: { type: "integer", title: "Score" }, minItems: 2 },
  },
};

/** M13: widget vocabulary scenario (fixture 019 shape). */
const eventSchema = {
  type: "object",
  title: "Event",
  properties: {
    title: { type: "string", title: "Title" },
    description: { type: "string", format: "textarea", title: "Description" },
    day: { type: "string", format: "date", title: "Day" },
    startsAt: { type: "string", format: "date-time", title: "Starts at" },
    at: { type: "string", format: "time", title: "At" },
    contact: { type: "string", format: "email", title: "Contact" },
    website: { type: "string", format: "uri", title: "Website" },
    passcode: { type: "string", format: "password", title: "Passcode" },
    priority: { type: "integer", minimum: 0, maximum: 10, title: "Priority" },
    tier: { enum: ["free", "pro"], title: "Tier" },
  },
  required: ["title", "contact"],
};

const eventUiSchema = {
  "/priority": { widget: "range", help: "0 to 10, from the schema bounds." },
  "/tier": { widget: "radio" },
};

const scenarios = [
  {
    title: "001 flat object",
    description: "Required lifted onto the name node; the enum becomes a select widget.",
    schema: personSchema,
    initialData: { name: "Lars" },
  },
  {
    title: "010 if/then cross-node",
    description:
      "Set country to US: region becomes required via a parent-scoped rule routed to the region node.",
    schema: accountSchema,
    initialData: {},
  },
  {
    title: "012 anyOf options",
    description: "Payment is an options node: both branches render until one fully matches.",
    schema: checkoutSchema,
    initialData: {},
  },
  {
    title: "UISchema: overrides",
    description:
      "widget, label, placeholder, help, and classNames rules. The role select renders as free text; the age field relabels, but still validates as an integer.",
    schema: profileSchema,
    uiSchema: profileUiSchema,
    initialData: {},
  },
  {
    title: "UISchema: hidden + order",
    description:
      "Zip sorts first (order: -1) and the required country code is hidden from rendering. Submit still returns it with the data: UISchema is render-only.",
    schema: addressSchema,
    uiSchema: addressUiSchema,
    initialData: { countryCode: "DK" },
  },
  {
    title: "018 array operations",
    description:
      "Add, remove, and reorder items through the M7 engine operations; the minItems rule surfaces live on scores.",
    schema: collectionSchema,
    initialData: { tags: ["x"], scores: [1, 2] },
  },
  {
    title: "019 widget vocabulary",
    description:
      "Format-derived widgets (textarea, date, datetime, time, email, url, password) plus radio and range UISchema overrides.",
    schema: eventSchema,
    uiSchema: eventUiSchema,
    initialData: { title: "Kickoff" },
  },
];

defineJsfElements();

const grid = document.getElementById("grid");
if (grid === null) {
  throw new Error("demo-webcomponents: missing #grid element");
}

for (const scenario of scenarios) {
  const card = document.createElement("section");
  card.className = "card";

  const title = document.createElement("h2");
  title.textContent = scenario.title;
  const description = document.createElement("p");
  description.className = "description";
  description.textContent = scenario.description;

  const form = document.createElement("jsf-form");
  form.init({
    schema: scenario.schema,
    initialData: scenario.initialData,
    uiSchema: scenario.uiSchema,
  });

  const panel = document.createElement("div");
  panel.className = "submit-panel";
  const submit = document.createElement("button");
  submit.type = "button";
  submit.textContent = "Submit";
  const result = document.createElement("pre");
  result.className = "result";
  result.hidden = true;
  submit.addEventListener("click", () => {
    const outcome = form.engine.submit();
    result.hidden = false;
    result.className = outcome.ok ? "result result-ok" : "result result-error";
    result.textContent = JSON.stringify(outcome, null, 2);
  });
  panel.append(submit, result);

  card.append(title, description, form, panel);
  grid.append(card);
}
