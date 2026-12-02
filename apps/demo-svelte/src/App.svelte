<script lang="ts">
  import type { JsonSchema } from "@json-subschema-form/core";
  import { JsfForm } from "@json-subschema-form/svelte";
  import SubmitPanel from "./SubmitPanel.svelte";
  import {
    accountSchema,
    addressSchema,
    addressUiSchema,
    checkoutSchema,
    collectionSchema,
    eventSchema,
    eventUiSchema,
    personSchema,
    profileSchema,
    profileUiSchema,
  } from "./schemas.ts";

  interface Scenario {
    title: string;
    description: string;
    schema: JsonSchema;
    initialData?: unknown;
    uiSchema?: Record<string, unknown>;
  }

  const scenarios: Scenario[] = [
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
</script>

<main class="app">
  <h1>json-subschema-form Svelte demo</h1>
  <p>
    Fixture scenarios rendered by the same Svelte adapter. Errors update live as you type; Submit runs
    the engine and prints its result.
  </p>
  <div class="grid">
    {#each scenarios as scenario (scenario.title)}
      <section class="card">
        <h2>{scenario.title}</h2>
        <p class="description">{scenario.description}</p>
        <JsfForm schema={scenario.schema} initialData={scenario.initialData} uiSchema={scenario.uiSchema}>
          <SubmitPanel />
        </JsfForm>
      </section>
    {/each}
  </div>
</main>
