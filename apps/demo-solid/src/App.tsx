import { createSignal, For, Show, type JSX } from "solid-js";
import type { JsonSchema, SubmitResult } from "@json-subschema-form/core";
import { FormLogic, useEngine } from "@json-subschema-form/solid";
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

/**
 * The demo scenarios are the core fixtures 001 (flat object with required
 * lifting and an enum select), 010 (if/then cross-node rule), and 012
 * (anyOf options node), plus a UISchema showcase exercising the rule
 * vocabulary (widget, label, hidden, order, placeholder, help) and the
 * 018 array-operations fixture. The engine drives them exactly like the
 * fixture replay tests do; this app only renders and submits.
 */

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

function SubmitPanel(): JSX.Element {
  const engine = useEngine();
  const [result, setResult] = createSignal<SubmitResult | null>(null);
  return (
    <div class="submit-panel">
      <button type="button" onClick={() => setResult(engine.submit())}>
        Submit
      </button>
      <Show when={result()} keyed>
        {(result) => (
          <pre class={result.ok ? "result result-ok" : "result result-error"}>
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
      </Show>
    </div>
  );
}

function ScenarioCard(props: Scenario): JSX.Element {
  return (
    <section class="card">
      <h2>{props.title}</h2>
      <p class="description">{props.description}</p>
      <FormLogic schema={props.schema} initialData={props.initialData} uiSchema={props.uiSchema}>
        <SubmitPanel />
      </FormLogic>
    </section>
  );
}

export function App(): JSX.Element {
  return (
    <main class="app">
      <h1>json-subschema-form Solid demo</h1>
      <p>
        Fixture scenarios rendered by the same Solid adapter. Errors update live as you type; Submit
        runs the engine and prints its result.
      </p>
      <div class="grid">
        <For each={scenarios}>
          {(scenario) => (
            <ScenarioCard
              title={scenario.title}
              description={scenario.description}
              schema={scenario.schema}
              initialData={scenario.initialData}
              uiSchema={scenario.uiSchema}
            />
          )}
        </For>
      </div>
    </main>
  );
}
