<script setup lang="ts">
import type { JsonSchema } from "@json-subschema-form/core";
import { FormLogic } from "@json-subschema-form/vue";
import SubmitPanel from "./SubmitPanel.vue";

/**
 * The demo scenarios are the core fixtures 001 (flat object with required
 * lifting and an enum select), 010 (if/then cross-node rule), and 012 (anyOf
 * options node), plus a UISchema showcase exercising the rule vocabulary
 * (widget, label, hidden, order, placeholder, help). The engine drives them
 * exactly like the fixture replay tests do; this app only renders and submits.
 */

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

const accountSchema: JsonSchema = {
  type: "object",
  title: "Account",
  properties: {
    country: { type: "string" },
    region: { type: "string" },
  },
  if: { properties: { country: { const: "US" } } },
  then: { required: ["region"] },
};

const checkoutSchema: JsonSchema = {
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
const profileSchema: JsonSchema = {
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
const addressSchema: JsonSchema = {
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
/** M7 fixture 018 shape: dedicated array operations. */
const collectionSchema: JsonSchema = {
  type: "object",
  title: "Collection",
  required: ["tags"],
  properties: {
    tags: { type: "array", items: { type: "string", title: "Tag" } },
    scores: { type: "array", items: { type: "integer", title: "Score" }, minItems: 2 },
  },
};

/** M13 fixture 019 shape: format-derived widget defaults plus radio/range overrides. */
const eventSchema: JsonSchema = {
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
</script>

<template>
  <main class="app">
    <h1>json-subschema-form Vue demo</h1>
    <p>
      Fixture scenarios rendered by the same Vue adapter. Errors update live
      as you type; Submit runs the engine and prints its result.
    </p>
    <div class="grid">
      <section class="card">
        <h2>001 flat object</h2>
        <p class="description">
          Required lifted onto the name node; the enum becomes a select widget.
        </p>
        <FormLogic :schema="personSchema" :initial-data="{ name: 'Lars' }">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>010 if/then cross-node</h2>
        <p class="description">
          Set country to US: region becomes required via a parent-scoped rule
          routed to the region node.
        </p>
        <FormLogic :schema="accountSchema" :initial-data="{}">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>012 anyOf options</h2>
        <p class="description">
          Payment is an options node: both branches render until one fully
          matches.
        </p>
        <FormLogic :schema="checkoutSchema" :initial-data="{}">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>UISchema: overrides</h2>
        <p class="description">
          widget, label, placeholder, help, and classNames rules. The role
          select renders as free text; the age field relabels, but still
          validates as an integer.
        </p>
        <FormLogic :schema="profileSchema" :ui-schema="profileUiSchema" :initial-data="{}">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>UISchema: hidden + order</h2>
        <p class="description">
          Zip sorts first (order: -1) and the required country code is hidden
          from rendering. Submit still returns it with the data, and clearing
          it would still block submit: UISchema is render-only.
        </p>
        <FormLogic :schema="addressSchema" :ui-schema="addressUiSchema" :initial-data="{ countryCode: 'DK' }">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>018 array operations</h2>
        <p class="description">
          Add, remove, and reorder items through the M7 engine operations; the
          minItems rule surfaces live on scores.
        </p>
        <FormLogic :schema="collectionSchema" :initial-data="{ tags: ['x'], scores: [1, 2] }">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>019 widget vocabulary</h2>
        <p class="description">
          Format-derived widgets (textarea, date, datetime, time, email, url,
          password) plus radio and range UISchema overrides.
        </p>
        <FormLogic :schema="eventSchema" :ui-schema="eventUiSchema" :initial-data="{ title: 'Kickoff' }">
          <SubmitPanel />
        </FormLogic>
      </section>
    </div>
  </main>
</template>
