# json-subschema-form: Multi-Target Architecture

Goal: one form engine, many frontends. The JSON Schema splitting, validation, data ownership, and error routing live in a **framework-agnostic core**. React, Vue, plain JavaScript, and Blazor are thin adapters that only bind engine state to rendering. The C# engine is a native port verified against the same conformance fixtures as the TypeScript core, so "the same logic" is enforced by CI, not by hope.

## Guiding principles

1. **One source of truth for data.** The engine owns the full data document. Components never hold their own copy; they render a slice and report changes by JSON Pointer. This removes the divergence risk in the original README design where each SubFormLogic "has its own data".
2. **Logic in the core, none in adapters.** If you find yourself writing an `if` about the schema in an adapter, it belongs in the core.
3. **Fixtures are the spec.** Every engine behavior is captured in JSON fixture files. Both the TypeScript core and the C# port must pass the identical suite. A feature without fixtures does not exist; an engine change without fixture updates is rejected by CI.
4. **JSON Pointers and node ids are the only cross-boundary currency.** No framework objects, component references, or rendering concepts cross the engine boundary. That is what makes the C# port possible.

## Layered architecture

```mermaid
flowchart TD
  react["react adapter (FormLogic, SubFormLogic)"]
  vue["vue adapter (composables + components)"]
  js["plain JS consumers (use core build directly)"]
  blazor["JsonSubschemaForm.Blazor (Razor components)"]
  coreTS["TypeScript core engine (splitter, validation, data store, events)"]
  coreCS["C# core engine (native port, JsonSchema.Net)"]
  fixtures["shared JSON conformance fixtures (the spec)"]
  react --> coreTS
  vue --> coreTS
  js --> coreTS
  blazor --> coreCS
  fixtures -.-> coreTS
  fixtures -.-> coreCS
```

The TypeScript core doubles as the "TypeScript" and "plain JavaScript" target: it is authored in TS, published with `.d.ts` types for TS consumers and a compiled CommonJS/ESM build for plain JS consumers.

## Monorepo layout

```text
json-subschema-form/
  packages/
    core/                 # TypeScript engine, zero UI/framework imports
    react/                # @json-subschema-form/react: hooks + FormLogic/SubFormLogic components
    vue/                  # @json-subschema-form/vue: composables + components
    fixtures/             # JSON conformance fixtures + loader used by all test suites
  dotnet/
    src/JsonSubschemaForm.Core/          # C# engine port
    src/JsonSubschemaForm.Blazor/        # Razor component library
    tests/JsonSubschemaForm.Core.Tests/  # xUnit conformance runner over the same fixtures
  apps/
    demo-react/
    demo-vue/
    demo-blazor/
  .github/workflows/     # CI: lint, boundaries check, TS tests, fixture conformance (TS + C#)
```

## Core engine contract

The engine API surface is deliberately small and mirrors 1:1 in C#:

```typescript
// packages/core: framework agnostic, no React/Vue/DOM imports

export interface SubschemaNode {
  id: string;          // stable node id, survives re-splits
  pointer: string;     // JSON Pointer into the full data document
  schema: object;      // self-contained subschema (refs already resolved)
  children: SubschemaNode[];
  ui: UINode;          // normalized UISchema node: what and how to render
}

export interface ValidationError {
  pointer: string;     // where in the data
  nodeId: string;      // which subschema node owns it
  keyword: string;     // which schema rule failed
  message: string;
  scope: "local" | "parent";  // local = within one node, parent = cross-node rule
}

export interface FormEngine {
  getTree(): SubschemaNode;
  getData(): unknown;                       // the single source of truth
  change(pointer: string, value: unknown): void;
  validateNode(nodeId: string): ValidationError[];   // cheap, runs on change
  validateAll(): ValidationError[];                 // local + parent-level rules
  submit(): SubmitResult;                           // validates all, emits result
  subscribe(listener: (e: EngineEvent) => void): () => void;
}
```

Event types: `nodeChanged`, `nodeValidated`, `errorsUpdated`, `submitBlocked`, `submitSucceeded`.

### Unidirectional change flow

```mermaid
sequenceDiagram
  participant W as Widget (any framework)
  participant A as Adapter component
  participant E as FormEngine
  W->>A: user edit
  A->>E: change(pointer, value)
  E->>E: update single data store
  E->>E: validate affected node's subschema
  E-->>A: nodeChanged + errorsUpdated events
  A-->>W: re-render only affected node
```

Cross-node errors (`allOf`, field dependencies, `if/then/else` spanning subschemas) are tagged `scope: "parent"`. The engine can run `validateAll` on demand, and always before submit; the `nodeId` on each error lets any adapter display it at the right place without knowing schema internals.

## Splitter rules (owned by the core, ported to C#)

The splitter is the hardest component and must live in the core where both implementations share it via fixtures:

1. **Traversal**: recurse through `properties`, `items`/`prefixItems`, `additionalProperties`, `patternProperties`.
2. **`$ref` resolution**: resolve at split time. Every emitted subschema is self-contained, so no node's validation depends on another node's schema.
3. **`required` lifting**: `required` lives as a sibling of `properties`; the splitter copies the relevant entries into each subschema and keeps parent-level constraints tagged for cross-validation.
4. **Conditionals**: `if/then/else`, `anyOf`/`oneOf` become option nodes; the engine re-splits the affected subtree when the selected option changes.
5. **Memoization**: splitter output is keyed by schema identity and rebuilt only for changed subtrees. Node ids remain stable across re-splits so adapters can keep component identity.

Validation stacks: **Ajv** (JSON Schema draft 2020-12) in the TypeScript core, **JsonSchema.Net** in the C# core, chosen for schema-model alignment between the two.

## Adapter responsibilities (and nothing more)

| Adapter | Binding mechanism | Contains |
| --- | --- | --- |
| React | `useSyncExternalStore` + context; `FormLogic` creates the engine, `SubFormLogic` subscribes per node | Components, memo wrappers, default RenderObjects |
| Vue | Composable wraps engine in a `shallowRef`; provide/inject down the component tree | Components, default RenderObjects |
| Plain JS | Uses `packages/core` build directly; `subscribe` drives any template approach | Nothing extra; core is the API |
| Blazor | C# engine; node events trigger `StateHasChanged` per node component | Razor components, default RenderObjects |

Rule of thumb for every adapter: it may only read node state, send `change`/`validateNode` calls, and map `UINode` types to components. Adapters carry no schema parsing, no validation, no data mutation.

## Fixture format (the shared spec)

```json
{
  "name": "nested-required-with-ref",
  "schema": { },
  "uiSchema": { },
  "initialData": { },
  "steps": [
    { "change": "/address/street", "value": "" }
  ],
  "expect": {
    "tree": { },
    "stepErrors": [ [ { "pointer": "/address/street", "scope": "local" } ] ],
    "submitResult": { "ok": false }
  }
}
```

- `packages/fixtures` holds the fixtures and a tiny loader published as an npm package and consumed as raw files by the xUnit runner.
- CI fails if either implementation produces a different tree, error set, or submit result for any fixture.
- New engine features start with fixtures; fixtures are reviewed like code.

## Maintainability gates (enforced in CI)

1. **Boundary check**: `eslint` `no-restricted-imports` plus a dependency check script fail if `packages/core` imports anything framework- or DOM-related, or if any adapter imports Ajv/schema internals directly.
2. **Fixture conformance**: identical suite green on TypeScript core and C# core.
3. **Adapter thinness**: adapters may only import the engine contract types from `@json-subschema-form/core`; internal engine modules are not exported.
4. **Versioning**: engine contract changes (events, node shape) are semver-major per package; adapters version independently.

## Delivery milestones

| Milestone | Content | Done when |
| --- | --- | --- |
| M1 | Fixture format + loader; core splitter + tree building | Splitter suite green in TS |
| M2 | Validation orchestrator, error routing, submit flow | Validation fixtures green in TS |
| M3 | React adapter + demo app | Demo renders fixture scenarios |
| M4 | Vue adapter + demo app | Same fixtures render in Vue |
| M5 | C# engine port + xUnit conformance runner | Full fixture suite green in C# |
| M6 | Blazor component library + demo | Demo renders the same scenarios |

Each milestone is independently shippable; M3 already delivers a usable React library while the port matures.

## Open design questions

1. UISchema normalization: how much of rjsf's `ui:order`/widget-selection semantics do we adopt vs invent?
2. Async validation hooks (server-side rules) in the event contract, or a later major version?
3. Array item add/remove operations: express as `change` on the array pointer, or dedicated engine operations?
4. Does the C# core also target non-Blazor .NET consumers (e.g. validating MAUI forms), which would argue for keeping the C# engine in a separate repo later?