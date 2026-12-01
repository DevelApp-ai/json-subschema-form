import { useState } from "react";
import type { ReactNode } from "react";
import type { JsonSchema, SubmitResult } from "@json-subschema-form/core";
import { FormLogic, useEngine } from "@json-subschema-form/react";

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

function SubmitPanel(): ReactNode {
  const engine = useEngine();
  const [result, setResult] = useState<SubmitResult | null>(null);
  return (
    <div className="submit-panel">
      <button type="button" onClick={() => setResult(engine.submit())}>
        Submit
      </button>
      {result !== null && (
        <pre className={result.ok ? "result result-ok" : "result result-error"}>
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

function ScenarioCard({
  title,
  description,
  schema,
  initialData,
}: {
  title: string;
  description: string;
  schema: JsonSchema;
  initialData?: unknown;
}): ReactNode {
  return (
    <section className="card">
      <h2>{title}</h2>
      <p className="description">{description}</p>
      <FormLogic schema={schema} initialData={initialData}>
        <SubmitPanel />
      </FormLogic>
    </section>
  );
}

export function App(): ReactNode {
  return (
    <main className="app">
      <h1>json-subschema-form React demo</h1>
      <p>
        Three fixture scenarios rendered by the same React adapter. Errors
        update live as you type; Submit runs the engine and prints its result.
      </p>
      <div className="grid">
        <ScenarioCard
          title="001 flat object"
          description="Required lifted onto the name node; the enum becomes a select widget."
          schema={personSchema}
          initialData={{ name: "Lars" }}
        />
        <ScenarioCard
          title="010 if/then cross-node"
          description="Set country to US: region becomes required via a parent-scoped rule routed to the region node."
          schema={accountSchema}
          initialData={{}}
        />
        <ScenarioCard
          title="012 anyOf options"
          description="Payment is an options node: both branches render until one fully matches."
          schema={checkoutSchema}
          initialData={{}}
        />
      </div>
    </main>
  );
}
