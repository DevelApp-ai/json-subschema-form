<script setup lang="ts">
import type { JsonSchema } from "@json-subschema-form/core";
import { FormLogic } from "@json-subschema-form/vue";
import SubmitPanel from "./SubmitPanel.vue";

/**
 * The three demo scenarios are the core fixtures 001 (flat object with
 * required lifting and an enum select), 010 (if/then cross-node rule), and
 * 012 (anyOf options node). The engine drives them exactly like the fixture
 * replay tests do; this app only renders and submits.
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
</script>

<template>
  <main class="app">
    <h1>json-subschema-form Vue demo</h1>
    <p>
      Three fixture scenarios rendered by the same Vue adapter. Errors update
      live as you type; Submit runs the engine and prints its result.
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
        <FormLogic :schema="accountSchema">
          <SubmitPanel />
        </FormLogic>
      </section>
      <section class="card">
        <h2>012 anyOf options</h2>
        <p class="description">
          Payment is an options node: both branches render until one fully
          matches.
        </p>
        <FormLogic :schema="checkoutSchema">
          <SubmitPanel />
        </FormLogic>
      </section>
    </div>
  </main>
</template>
