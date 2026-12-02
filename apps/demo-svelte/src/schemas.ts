import type { JsonSchema } from "@json-subschema-form/core";

/**
 * The demo scenarios are the core fixtures 001 (flat object with required
 * lifting and an enum select), 010 (if/then cross-node rule), and 012
 * (anyOf options node), plus a UISchema showcase exercising the rule
 * vocabulary (widget, label, hidden, order, placeholder, help). The engine
 * drives them exactly like the fixture replay tests do; this app only
 * renders and submits.
 */

export const personSchema: JsonSchema = {
  type: "object",
  title: "Person",
  properties: {
    name: { type: "string", title: "Name" },
    age: { type: "integer", minimum: 0 },
    role: { enum: ["admin", "user"], title: "Role" },
  },
  required: ["name"],
};

export const accountSchema: JsonSchema = {
  type: "object",
  title: "Account",
  properties: {
    country: { type: "string" },
    region: { type: "string" },
  },
  if: { properties: { country: { const: "US" } } },
  then: { required: ["region"] },
};

export const checkoutSchema: JsonSchema = {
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
export const profileSchema: JsonSchema = {
  type: "object",
  title: "Profile",
  properties: {
    fullName: { type: "string", title: "Full name" },
    age: { type: "integer", minimum: 0 },
    role: { enum: ["admin", "user"], title: "Role" },
  },
  required: ["fullName"],
};

export const profileUiSchema = {
  "/role": { widget: "text", label: "Role (free text)" },
  "/age": {
    label: "Your age",
    placeholder: "e.g. 42",
    help: "UISchema changes widgets and labels; validation still expects an integer.",
    classNames: "profile-age",
  },
};

/** Fixture 016 shape: order reorders, hidden removes rendering only. */
export const addressSchema: JsonSchema = {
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

export const addressUiSchema = {
  "/zip": { order: -1 },
  "/countryCode": { hidden: true },
};

/** M7: dedicated array operations scenario (fixture 018 shape). */
export const collectionSchema: JsonSchema = {
  type: "object",
  title: "Collection",
  required: ["tags"],
  properties: {
    tags: { type: "array", items: { type: "string", title: "Tag" } },
    scores: { type: "array", items: { type: "integer", title: "Score" }, minItems: 2 },
  },
};

/** M13: widget vocabulary scenario (fixture 019 shape): format-derived widget defaults plus radio/range UISchema overrides. */
export const eventSchema: JsonSchema = {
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

export const eventUiSchema = {
  "/priority": { widget: "range", help: "0 to 10, from the schema bounds." },
  "/tier": { widget: "radio" },
};
