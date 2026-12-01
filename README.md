# json-subschema-form

Used to create forms from JSON Schema by splitting the schema into subschemas that are validated individually.

One form engine, many frontends: the schema splitting, validation, data ownership, and error routing live in a framework-agnostic core, with thin adapters for React, Vue, plain JavaScript, and Blazor (a native C# port verified against the same conformance fixtures). "The same logic" across languages is enforced by CI, not by convention.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full design: layered architecture, engine contract, splitter rules, fixture format, and delivery milestones M1-M6. The delivery plan is tracked as a parent issue with one sub-issue per milestone.

Live demo (fixture scenarios plus the UISchema showcase, built from [apps/demo-react](./apps/demo-react)): https://develapp-ai.github.io/json-subschema-form/
