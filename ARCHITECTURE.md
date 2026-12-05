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
  coreCS["C# core engine (native port, built-in validator)"]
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

Validation stacks: the TypeScript core ships a **built-in validator behind a `Validator` interface**, covering the pragmatic JSON Schema 2020-12 subset exercised by the shared fixtures (type, enum, const, required, properties/patternProperties/additionalProperties, min/maxProperties, items/prefixItems, min/maxItems, uniqueItems, minLength/maxLength/pattern, numeric comparisons, multipleOf, allOf/anyOf/oneOf/not, if/then/else, dependentRequired/dependentSchemas). The zero-dependency constraint from the D0 decisions rules out Ajv at runtime for now; an Ajv-backed `Validator` can be dropped in later without touching the engine or adapters. The C# core follows the same shape: it is a 1:1 port of the built-in validator behind an `IValidator` interface rather than a JsonSchema.Net adoption (see the M5 decisions); the shared fixtures deliberately stay within the common subset, so both stacks stay conformant.

## Adapter responsibilities (and nothing more)

| Adapter | Binding mechanism | Contains |
| --- | --- | --- |
| React | `useSyncExternalStore` + context; `FormLogic` creates the engine, `SubFormLogic` subscribes per node | Components, memo wrappers, default RenderObjects |
| Vue | Composable wraps engine in a `shallowRef`; provide/inject down the component tree | Components, default RenderObjects |
| Svelte | Runes: the core's per-node store feeds a `$state` version counter; context travels as a `setContext` thunk | Components (JsfForm/JsfNode), default widgets, registry override |
| Solid | Signals: the core's per-node store bumps a `createSignal` version counter inside a `createEffect`; a single `createMemo` re-renders the node; context is a provided thunk | Components (FormLogic/SubFormLogic), default RenderObjects, registry override |
| Web Components | Vanilla custom elements: `jsf-form` builds the engine, `jsf-node` subscribes per node through the DOM-free binding and re-renders its subtree; context travels as a direct element property | Custom elements, DOM widget builders, registry override |
| Angular | Standalone components + signals: `jsf-form` provides the context signal through `useExisting`, `jsf-node` subscribes per node in an `effect` and renders the widget via `NgComponentOutlet` | Components (jsf-form/jsf-node), default widgets, registry override |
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
| M7 | Dedicated array operations (fixture format v2, both engines, all adapters) | Fixture 018 + op tests green in TS and C# |
| M8 | Svelte adapter + demo | Same fixtures render in Svelte |
| M9 | Solid adapter + demo | Same fixtures render in Solid |
| M10 | Web Components adapter (vanilla, zero-dependency) + demo | Same fixtures render as custom elements |
| M11 | Angular adapter + demo | Same fixtures render in Angular |
| M12 | MAUI (BlazorWebView) hosting documentation | Docs + sample wiring published |
| M13 | Widget vocabulary expansion (format-derived defaults, radio/range overrides) | Fixture 019 green in TS and C#, all adapters render the new widgets |
| M14 | GitHub Pages site hosting every demo | Pages workflow builds all demos into one site |
| M15 | Package publication (npm + NuGet + GitHub Packages) | publish workflow ships 0.1.0 packages |

Each milestone is independently shippable; M3 already delivers a usable React library while the port matures.

## Design decisions (D0, 2026-12-01)

Recorded while starting M1; re-open the D0 tracking issue if any of these need revisiting.

1. **UISchema normalization**: minimal normalized UINode (field / group / options), generated by default from the schema. We adopt rjsf's concepts (ordering, widget selection) but not its format. Custom overrides are deferred to M3, when concrete adapter needs are known.
2. **Async validation hooks**: out of scope for v1. The event contract stays synchronous; server-side rules can be added in a later semver-major.
3. **Array item add/remove**: dedicated engine operations rather than change() on the array pointer, so adapters can express intent. Planned with M2.
4. **C# core scope**: stays in this monorepo. Targeting non-Blazor .NET consumers (MAUI etc.) is a later decision.

### M1 scoping decisions

- **if/then/else** and **patternProperties/additionalProperties** stay on the node's subschema and are evaluated by validation (M2); they do not change tree structure. Only anyOf/oneOf become option nodes.
- **Node ids** are the node's JSON Pointer, plus a `#i` suffix for anyOf/oneOf branches, so component identity survives re-splits as long as data locations persist.
- **Recursive (self-referential) $refs** throw a clear error at split time; structural support is deferred.
- **draft-07 tuple form** (items as an array) is treated as prefixItems.
- **Fixture format v1** asserts the projected tree plus optional dataAfter; stepErrors and submitResult expectations land with M2. Expectations are projection-based so the internal representation can evolve without breaking fixtures.
- **Zero-dependency TypeScript core**: node --test with native type stripping runs the suite, tsc --noEmit typechecks in CI. The published dist bundle lands with the adapters (M3).

### M2 decisions (2026-12-01)

- **Validator port**: validation runs behind the `Validator` interface; the built-in implementation covers the subset above. Schemas are $ref-free by the time they reach validation, because the splitter resolves refs at split time.
- **Absence rule**: a subschema node is only validated when its instance location exists in the data. Missing required properties are reported solely by the parent's `required` keyword and routed to the child node, mirroring `properties` semantics and avoiding duplicate errors.
- **Error deduplication**: errors are deduplicated by (pointer, keyword, scope, nodeId), since parent and child subschemas intentionally overlap.
- **Options nodes**: anyOf/oneOf are evaluated as composition keywords; a failed disjunction emits a single parent-scoped error, not per-branch sub-errors. Detailed per-branch errors land with option-selection UX (M3).
- **Error store semantics**: `validateNode` updates one node's entry (change() auto-validates the owning node); `validateAll` and `submit` rebuild the whole state. `getErrors()` returns the accumulated state.

### M3 decisions (2026-12-01)

- **createElement adapter, no JSX**: the React adapter is written in plain `.ts` using `createElement`, so it runs under `node --test` without a build step and JSX stays in consumer land (demo app, consumers).
- **Widget registry as the override mechanism** (resolving D0 decision #1): `FormLogic` accepts a `widgets` prop, a partial registry merged over `DefaultRenderObjects`. Widgets receive `(node, value, errors, onChange, children?)` and nothing more; they never touch the engine directly.
- **Per-node external stores**: `useNodeData(nodeId)` binds one node to React via `useSyncExternalStore` over a version-counter store that bumps only for events inside that node's subtree (change, validation, own error-set changes). No global re-render.
- **`engine.peek()`**: exposes the internal data reference (read-only) so adapters can memoize on slice identity through immutable structural sharing; `getData()` remains the cloning API.
- **Options nodes**: all branches render (no branch-selection UX yet); per-branch error surfacing and selection operations are deferred together with array operations.
- **Arrays**: existing items render through a leaf item template; Add appends the default item value. Remove/reorder/move are deferred until the dedicated engine operations land (D0 decision #3).

### M4 decisions (2026-12-01)

- **Composable over hooks**: `useNodeData(nodeId)` mirrors the React adapter, but the node store's version counter feeds a Vue `ref` read inside `computed` slices, so only computeds of affected nodes re-evaluate. No global re-render, same granularity as M3.
- **provide/inject carries a shallowRef context**: FormLogic holds the built context (engine, node stores, merged widget registry) in a `shallowRef`; changing the identity of schema/initialData/uiSchema/widgets rebuilds it and remounts the tree against the new engine (consumers swapping schemas at runtime key their slot content, the idiomatic Vue pattern).
- **Shared node-store module**: the vue-free `store.ts` (per-node version counters) is the same module design as the React adapter's, unit-tested independently. If a third adapter needs it, it moves to the core; until then the adapters stay independent of each other.
- **Functional widgets with declared props**: default RenderObjects are plain render functions (`h()`, no SFCs) with an explicit shared props list, so widget props never leak as DOM attrs. Same `jsf-*` classes and the same `widgets` override mechanism as React.
- **Demo parity**: apps/demo-vue uses idiomatic Vue (SFC + script setup) while the adapter itself stays SFC-free, mirroring the JSX-in-consumer-land rule from M3.

### UISchema decisions (2026-12-01)

UISchema was a pass-through placeholder until now; these decisions make it a real contract (tracked as a plan sub-issue).

- **Pointer-keyed rules**: a UiSchema maps node ids to rules. A node's id is its JSON Pointer ("" for the root), plus a `#i` suffix for anyOf/oneOf branches. Same location, same rule: two anyOf branches with a field at the same pointer share one rule deliberately.
- **Rule vocabulary**: `widget` (registry name), `label` (overrides node and UINode label), `hidden`, `order`, `placeholder`, `help`, `classNames`. Unknown keys and wrong-typed values are ignored (coerced, never trusted), so the vocabulary can grow without breaking older cores; malformed entries (strings, arrays, null) are ignored too.
- **Applied at split time by the core**: one pass refines UINodes, labels, and child order immediately after splitting. Every adapter (and the C# port) sees identical UINodes and carries zero UISchema logic; adapters only honor `hidden` at render time and render the UINode extras.
- **Render-only contract**: UISchema never changes validation, data, or submit results. A hidden required field still blocks submit; its errors simply have no visible home. Consumers hiding fields should default their data accordingly.
- **`order` is a stable sort weight** among group children (default 0; ties keep schema order). Option branches are never reordered: branches are alternatives, not a layout.
- **Memoization** is keyed on (schema, uiSchema) identity pairs, so the same schema under two different UISchemas splits to two correct cached trees.
- **Fixtures are the spec**: fixtures 015 (overrides), 016 (hidden + order, including the render-only submit proof), and 017 (branch keys) pin the semantics for both cores; the tree projection carries the UISchema extras (`hidden`, `placeholder`, `help`, `classNames`) only when a rule set them.
- **Pages deployment**: `static.yml` builds apps/demo-react and deploys its `dist` (the starter workflow uploaded the raw repository). Demos build with a relative asset base so the same bundle works on Pages subpaths.

### M5 decisions (2026-12-01)

- **Port the built-in validator 1:1 instead of adopting JsonSchema.Net.** Issue #7 and the original layer diagram said "JsonSchema.Net for schema validation"; the port deviates deliberately. The shared fixtures pin our error projections (pointer, nodeId, keyword, scope), the absence rule, and the single parent-scoped anyOf error, so only a faithful port of the TS validator guarantees identical trees, error sets, and submit results. JsonSchema.Net remains a drop-in option behind `IValidator`, exactly like Ajv behind the TS `Validator`.
- **System.Text.Json.Nodes data model.** `JsonNode`/`JsonObject`/`JsonArray` everywhere, zero external dependencies (System.Text.Json is in the BCL). JSON null is a null reference, so "absent vs null" is distinguished by the `TryGetPointer` found flag, mirroring the TS `getPointer` convention.
- **Clone-at-boundary instead of structural sharing.** A `JsonNode` cannot be shared across parents, so the TS immutable-sharing optimization is replaced by deep clones at engine boundaries (`Change` clones the incoming value, `GetData`/`Submit` clone outbound data). Adapters (M6) will use the same per-node version counters as the TS adapters instead of relying on slice identity.
- **In-place mutation.** `SetPointer` mutates the data tree in place (creating containers as needed, padding arrays with JSON nulls), which is safe because the engine owns the tree and clones at every boundary.
- **Custom `Json.DeepEquals`.** Order-insensitive objects, order-sensitive arrays, numeric equality by value (1 and 1.0 equal), kind mismatches never equal. Mirrors the TS `deepEqual` used by the conformance runner.
- **Code-point lengths and ordinal sorting.** String lengths count Unicode code points (`EnumerateRunes`) to match JS `length` semantics for minLength/maxLength; fixture-critical sorting uses `StringComparer.Ordinal`, matching TS `localeCompare` on the ASCII fixture vocabulary. `multipleOf` uses a 1e-9 relative tolerance and `MidpointRounding.AwayFromZero` mirrors `Math.round` where the TS validator rounds.
- **Fixtures consumed as raw files.** The test project copies `packages/fixtures/fixtures/*.json` to its output directory (`CopyToOutputDirectory`) and replays them from there, so the C# conformance runner reads byte-identical fixture files without an npm step.
- **net8.0, xUnit 2.9.2.** The solution (`dotnet/JsonSubschemaForm.sln`) holds `src/JsonSubschemaForm.Core` (no packages) and `tests/JsonSubschemaForm.Core.Tests` (xunit + Test SDK); CI runs it as a separate `dotnet` job, independent of the npm lane.

### M6 decisions (2026-12-01)

- **Mirror of the React adapter, not a Blazor re-imagining.** `JsfForm` is FormLogic (creates the engine, cascades the context, renders the tree plus child content), `JsfNode` is SubFormLogic (per-node subscription, hidden handling, kind dispatch), the widget components are the RenderObjects, and the registry is the same `widgets` merge: the `Widgets` parameter maps widget names to component types over `WidgetRegistry.Default`. Same `jsf-*` classes, same semantic markup, same label/required/help/error rendering.
- **Pre-rendered children as fragments.** Group children, option branches, and array items are passed to widgets as pre-rendered fragments (`RenderFragment` / `RenderFragment<int>`), mirroring the TS pre-rendered-children contract: widget overrides arrange content but never touch the engine, schema, or data.
- **Per-node version counters.** `ExternalStore` is a 1:1 port of store.ts (subtree pointer matching, descendant validation matching, error-signature gating); `JsfNode` subscribes to its node's store and re-renders only when its subtree is affected. The cascading context is rebuilt only when the identity of schema/initialData/uiSchema/widgets changes, mirroring FormLogic's useMemo.
- **`Unset` added to the C# core.** The TS core stores `undefined` when a field is cleared, which reads back as absent; `JsonNode` cannot hold undefined, and `Change(pointer, null)` stores an explicit JSON null (fixture-pinned). The additive `IFormEngine.Unset(pointer)` removes the location instead, and the number widget maps an emptied input to it. Hidden-field semantics stay render-only: a hidden required field still blocks submit.
- **Package reference, not framework reference.** A Razor class library consumed by Blazor WebAssembly apps cannot carry `FrameworkReference Microsoft.AspNetCore.App` (NETSDK1082: no browser-wasm runtime pack), so the library references `Microsoft.AspNetCore.Components.Web` as a package; the bUnit test project carries the framework reference (it never builds under the browser-wasm RID).
- **bUnit render suite as the C# adapter spec.** All 17 shared fixtures render through the real components, plus interaction tests pinning the engine contract as seen from Blazor: owner-only validation on change (cross-node rules surface on ValidateAll/Submit, then clear live when the owning node revalidates), the empty-number absence rule, hidden render-only behavior, widget overrides, options branches, and array Add.
- **Demo parity.** `dotnet/apps/demo-blazor` is a Blazor WebAssembly app rendering the same five scenarios as demo-react (fixtures 001/010/012 shapes plus the two UISchema showcases), with a SubmitPanel that prints the engine's SubmitResult. CI builds it in the `dotnet` job.

### M7 decisions (2026-12-02)

- **Dedicated array operations close D0 decision #3.** `addItem(pointer, index?, value?)`, `removeItem(pointer, index)`, and `moveItem(pointer, from, to)` land on the engine contract (TS `FormEngine`, C# `IFormEngine`); adapters stop rebuilding whole arrays through `change()`. Each op mutates the array, emits `nodeChanged` for the array pointer, and validates the owning node, exactly like `change()`.
- **No-op bounds, never throws.** Out-of-range indexes are no-ops so widgets can render controls freely: `removeItem`/`moveItem` ignore bad indexes, `addItem` clamps the insert index to `[0, length]`, a missing location is created by `addItem` (like `change()` creating containers), and an existing non-array or JSON-null location makes every op a no-op (`Array.isArray(null) === false` on the TS side).
- **Engine-derived defaults.** `addItem` without a value derives the item from the template node's kind (string `""`, integer/number `0`, boolean `false`, object `{}`, array `[]`) - the same mapping the adapters' `defaultItemValue` already used, now owned by the core so every adapter (and the C# port) agrees. Pinned by unit tests in both engines plus fixture 018.
- **Fixture format v2.** `steps` entries are now `change` steps or `op` steps (`{ "op": "addItem" | "removeItem" | "moveItem", "pointer", ... }`); both conformance runners dispatch op steps to the engine methods. Fixture 018 pins the full vocabulary: default append, insert at index, explicit value, move, out-of-range no-ops, and the owner-node `minItems` error after `removeItem`.
- **Widgets receive bound operations, still engine-free.** Each adapter's `useNodeData`/`JsfNode` now exposes `operations` bound to the node's pointer; array widgets render per-item controls (`.jsf-item-controls` with `.jsf-move-up`, `.jsf-move-down`, `.jsf-remove`, disabled at the bounds) and route Add through `addItem()` when operations are present (the legacy clone-and-`onChange` path stays as the fallback). The prop is additive and optional, so existing custom widgets compile and behave unchanged.
- **Option-branch selection stays deferred.** Branch selection UX (and per-branch error surfacing, deferred since M2/M3) is deliberately out of this milestone; it needs its own fixture vocabulary and engine semantics. Tracked on the plan.

### M8 decisions (2026-12-02)

- **The store moved to the core, as promised in M4.** `createNodeStoreFactory`/`ExternalStore`/`pointerWithin`/`errorSignature` now live in `@json-subschema-form/core` (framework-free, still unit-tested under node --test); the React and Vue adapters import from the core and re-export for compatibility. The M4 decision said the module moves "if a third adapter needs it" - the Svelte adapter is the third.
- **Runes bind the store, the engine never enters Svelte.** `JsfNode` subscribes through an `$effect` (resubscribing when the engine identity changes) and feeds the store's version counter into a `$state`; `node`/`value`/`errors` are `$derived` reads keyed on that counter, so only affected nodes re-render - the same granularity as the React and Vue adapters.
- **Context as a thunk.** Svelte's `setContext` stores a snapshot, so `JsfForm` provides `() => context` and `useFormContext()` calls it inside a `$derived`: a rebuilt engine (new `schema`/`initialData`/`uiSchema`/`widgets` identity) reaches every consumer live, mirroring the Vue adapter's shallowRef provide/inject. A `{#key}` block in `JsfForm` remounts the tree against the new engine.
- **Snippets carry pre-rendered children.** Group children, option branches, and array items arrive as snippet props (`children`, `branch(index)`, `item(index)`), the Svelte equivalent of the TS adapters' pre-rendered children contract: widget overrides arrange content but never touch the engine, schema, or data.
- **Widgets are .svelte components in a registry.** `defaultWidgets` maps widget names to components (the Svelte RenderObjects); JsfForm's `widgets` prop merges overrides over it. Widget props are typed per widget (`FieldWidgetProps`, `GroupWidgetProps`, `OptionsWidgetProps`, `ArrayWidgetProps`); the registry itself is keyed by name like the TS adapters.
- **Svelte-free adapter logic is node --test-testable.** `src/adapter.ts` (registry merge, default item value, bound array operations) and the core-owned store run locally without svelte installed; the .svelte surface is verified in CI by `svelte-check` plus the demo build (vite compiles the adapter and demo together).
- **Adapter ships source, consumers compile.** The package's entry points at `.svelte`/`.ts` source like the React/Vue adapters; consumers' bundlers compile it (svelte fields in package.json mirror the TS adapters' `main`/`exports`). The demo app (`apps/demo-svelte`) builds with vite in CI's existing build step - no new CI lane was needed, the workspace scripts picked it up.
- **Demo parity plus arrays.** The demo renders the same five scenarios as demo-react and adds a sixth (fixture 018) showing the M7 add/remove/move controls live.

### M9 decisions (2026-12-02)

- **Solid mirrors the React adapter component-for-component.** `FormLogic` creates the engine and provides the context thunk; `SubFormLogic` subscribes per node and delegates to the RenderObject registry (`Dynamic` + `context.widgets`), with the same hidden/options/array/object branching and the same `jsf-*` markup.
- **The store binds through signals.** `SubFormLogic` runs a `createEffect` that subscribes to the core's per-node store (re-running when the engine is rebuilt or the node id changes; the returned unsubscriber doubles as the effect cleanup) and feeds the store's version counter into a `createSignal`. A single `createMemo` over that signal recomputes the node slice and re-mounts the node's widget subtree on every store notification, matching the React adapter's render granularity while the rest of the tree stays untouched.
- **Context is a provided thunk, like Svelte.** `FormLogic` provides the `createMemo` itself; consumers call `useFormContext()` inside reactive scopes, so a rebuilt engine (new `schema`/`initialData`/`uiSchema`/`widgets` identity) reaches every consumer live without remounting the form.
- **Pre-rendered children as JSX.** Group children, option branches, and array items are rendered by `SubFormLogic` into JSX arrays passed as props, the Solid equivalent of the TS adapters' pre-rendered children contract: widget overrides arrange content but never touch the engine, schema, or data. `renderItem(index)` builds each array item widget with the pointer-filtered errors and the array-rebuild `onChange`, exactly as in React.
- **Markup follows Solid conventions, not React's.** `class` instead of `className`, `onInput` (not `onChange`) for live text/number updates, `onChange` for checkbox/select, and `checked` for booleans. Everything else is the same semantic, unstyled `jsf-*` markup.
- **Solid-free adapter logic is node --test-testable.** `src/adapter.ts` (registry merge, default item value, bound array operations) is the same module as the Svelte adapter's and runs locally without solid-js installed; the TSX surface is verified in CI by `tsc` (the typecheck lane) plus the demo build (vite-plugin-solid compiles the adapter and demo together).
- **Adapter ships source, consumers compile.** The package's entry point is `.ts`/`.tsx` source like the other TS adapters; peer dependency on `solid-js ^1.9.0`, no runtime bundling.
- **Demo parity plus arrays.** `apps/demo-solid` renders the same six scenarios as demo-svelte (the five standard fixtures plus 018 array operations) with vite-plugin-solid and the shared `demo.css`.

### M10 decisions (2026-12-02)

- **Zero-dependency honored: vanilla custom elements, no Lit.** The only dependency is the core workspace package. Widgets are plain DOM-building functions (`(props) => HTMLElement`), the elements extend `HTMLElement` directly, and everything renders into light DOM (no shadow root), so consumers style the `jsf-*` classes with plain CSS - the same unstyled-markup contract as every other adapter.
- **`jsf-form` is the context, `jsf-node` is SubFormLogic.** The form element creates the engine from its `schema`/`initialData`/`uiSchema`/`widgets` properties (an `init()` convenience sets all four in one rebuild); changing any of them rebuilds the engine and remounts the root node, the same identity contract as the TS adapters' context. `engine` stays readable on the element for submit/validate calls from outside the form tree.
- **The engine binding is DOM-free and unit-tested.** `src/binding.ts` (`createNodeBinding`: subscribe via the core's store factory, notify on change, `rebind()` re-reads the target so an engine rebuild is one call away, `dispose()` is idempotent) plus `src/adapter.ts` (registry merge, default item value, bound array operations) run under plain `node --test` (7 tests) with a real engine and the real stores - no DOM in sight. The DOM surface (`elements.ts`, `render.ts`) is verified by `tsc`, the esbuild bundle, and the demo.
- **Pre-rendered children as `jsf-node` elements.** Group children and option branches are wired by the adapter (`form` context and `nodeId` travel as element properties) and passed to widgets as `children`; array items go through `renderItem(index)` with pointer-filtered errors and the array-rebuild `onChange` - the same contract as the TS adapters, so widget overrides arrange content but never touch the engine, schema, or data.
- **Per-node re-render granularity, teardown via the DOM.** A `jsf-node` re-renders only on its own store's notifications (siblings untouched, like the other adapters); removing a widget subtree disposes every descendant binding through `disconnectedCallback`, so re-render is a `replaceChildren()` plus one append.
- **An ES build for script-tag consumers.** `npm run build` (esbuild, a dev dependency of the package only) bundles the adapter plus core into `dist/webcomponents.esm.js` - ESM, browser platform - so any page can mount the adapter with a single module script and no bundler. Source remains the package entry point for bundler consumers.
- **The demo is a static page.** `apps/demo-webcomponents` is plain HTML + JS with no build step: it imports the ES build by relative path, defines the elements, and renders the same six scenarios as demo-svelte/demo-solid (five standard fixtures + 018 array operations) with Submit via `form.engine.submit()`. Build the package, serve the repo root with any static server, open the page; CI verifies the page script's syntax (`node --check`) in the build lane.

### M11 decisions (2026-12-02)

- **Standalone components + signals, no zoneless bets.** `jsf-form` builds the engine in a `computed` over the `schema`/`initialData`/`uiSchema`/`widgets` signal inputs (identity change rebuilds, the same contract as the other TS adapters) and provides itself under the `JSF_FORM` injection token (`useExisting`), so every `jsf-node` in the subtree injects the live context signal. `jsf-node` subscribes per node in an `effect` (resubscribing on engine rebuild; `onCleanup` carries the unsubscriber) and feeds the store's version counter into a signal; one `computed` view re-renders the node's widget via `NgComponentOutlet`. The demo runs zone-based change detection (`zone.js`), the boring path.
- **Structural widgets receive node lists, not pre-rendered views.** Angular views cannot cross the template boundary, so the group and options widgets receive the visible child/branch nodes and render the adapter's own `jsf-node` component themselves; the contract is preserved (widget overrides arrange content but never touch the engine, schema, or data), only the carrier changed.
- **`renderItem` became `itemViews`.** `jsf-node` pre-computes one component + inputs bundle per array item (leaf widget, pointer-filtered errors, array-rebuild `onChange` - the exact React values) and the array widget renders them through `NgComponentOutlet` with the M7 controls (add/remove/move, disabled at bounds, Add preferring `operations` with the `onChange` + `defaultItemValue` fallback).
- **Widgets are standalone components with signal inputs** and the usual `jsf-*` inline templates, keyed by name in the registry; `jsf-form`'s `widgets` input merges overrides over `DefaultWidgets`.
- **No Angular CLI anywhere.** The package ships `.ts` source (peer `@angular/core ^19`); the demo compiles with plain esbuild in JIT mode (`zone.js` + `@angular/compiler` side-effect imports, inline templates), so the build lane verifies the bundle without the CLI's install weight. CI typechecks both workspaces with plain `tsc` (`experimentalDecorators`, `erasableSyntaxOnly` off for this package only; templates are strings to tsc, so template type checking stays a CLI feature we deliberately do not depend on).
- **Angular-free adapter logic is node --test-testable.** `src/adapter.ts` (registry merge, default item value, bound array operations) is the same module as the Svelte/Solid/Web Components adapters and runs locally without Angular installed (4 tests); the component surface is verified by `tsc` plus the esbuild bundle.
- **Demo parity plus arrays.** `apps/demo-angular` renders the same six scenarios as demo-svelte/demo-solid/demo-webcomponents; Submit binds the form's `engine` computed through a template reference (`<jsf-form #form ... />`), since projected content keeps its own injector and cannot inject the form's context token.

### M12 decisions (2026-12-02)

- **Docs only, as planned (D0 decision #4 follow-up).** `docs/maui.md` documents hosting the Blazor component library in .NET MAUI via `BlazorWebView`: service registration (`AddMauiBlazorWebView`), the `Resources/Raw/wwwroot` host page, the `RootComponent` wiring, and a sample `JsfForm` + submit panel using the same cascading `FormLogicContext` as the WebAssembly demo. No adapter code changed, because none was needed: the library is a plain RCL with no server, no JS interop, and no `FrameworkReference`.
- **The engine contract is device-local.** The doc states explicitly what MAUI hosting means for the engine: splitting, validation, error routing, and per-node re-render all execute inside the WebView's .NET runtime; UISchema stays render-only; identity rebuilds behave like the TS adapters' context identity. Widget overrides and the M7 array operations work identically to the web demo.
- **README points at the doc** from the C# section; the milestone table and adapter table needed no new rows (MAUI is a host, not an adapter).

### M13 decisions (2026-12-02)

- **Format-derived defaults, one vocabulary everywhere.** The splitter now derives a string field's default widget from `format`: `date` -> date, `date-time` -> datetime (datetime-local), `time` -> time, `email` -> email, `uri` -> url, `password` -> password, `textarea` -> textarea. Unknown formats stay `text`, and `enum` keeps its `select` default, so existing schemas render unchanged except where they opt in through `format`. Validation ignores `format` entirely; it is a rendering hint, so the tree projection is the only fixture-level change beyond the new fixture (003's email field moved from text to email).
- **radio and range are override-only, never defaults.** A UISchema `{ "widget": "radio" }` renders an enum as radios; `{ "widget": "range" }` renders a number as a slider carrying the schema's `minimum`/`maximum`/`multipleOf` as bounds and step. Both live in the same registry merge as every other widget, so custom registries keep working.
- **Nine widgets per adapter, same contract.** textarea, date, datetime, time, email, url, password, radio, and range ship in React, Vue, Svelte (per-widget .svelte files), Solid, Web Components, Angular (a `TypedInputWidget` base whose subclasses share one inline template), and Blazor (per-widget .razor components). All report edits through the same onChange contract; range reports numbers and clears the location when emptied through the remove path.
- **Unknown widget names fall back to text in every adapter**, so a typo or a registry/schema version skew degrades to a usable field instead of a crash.
- **Fixture 019 pins the vocabulary on both engines:** the format-derived defaults, both overrides, an unknown format staying text, and enum staying select. The Blazor bUnit suite additionally renders the typed inputs through real components, picks a radio value, and checks the range bounds end to end.

### M14 decisions (2026-12-02)

- **One Pages site, per-demo subpaths.** The Pages workflow builds every demo into a single site: a landing page (`apps/landing/index.html`) links `./react/`, `./vue/`, `./svelte/`, `./solid/`, `./angular/`, and `./webcomponents/`, each the unchanged build output of its demo.
- **No path rewrites needed.** The Vite demos already build with `base: "./"`, the Angular demo's page references `./dist/app.js` and `./src/demo.css` relatively, and the Web Components page imports the package's ES build at repo-relative depth (`../../../packages/webcomponents/dist/`), so the workflow reproduces that depth inside the site (`site/packages/webcomponents/dist/`) and copies files verbatim.
- **One build call.** `npm run build --workspaces --if-present` produces everything the site needs (the five framework demo builds plus the Web Components ES bundle); assembly is plain `cp`, ending with a `test -f` asserting the webcomponents import resolves inside the site.
- **The trigger widened** to `packages/**`, `apps/**` (any demo or the landing page can change the site), `package.json`, and the workflow itself.

### M15 decisions (2026-12-02)

- **Published packages are real JS + d.ts, not workspace TS source.** Every package gains a dist build exercised by the ordinary CI build lane: tsc emit (`rewriteRelativeImportExtensions` handles the `.ts` import specifiers) for core, fixtures, react, vue, svelte, and webcomponents; babel (`preset-solid` + `preset-typescript`, with declaration-only tsc) for Solid, whose JSX tsc cannot transform; ng-packagr for Angular, whose publishable manifest is generated in `packages/angular/dist`. Svelte publishes the `.svelte` sources next to the emitted JS (library convention), and webcomponents keeps shipping the esbuild ES bundle alongside the dist.
- **Dev resolution stays on src.** npm's `publishConfig` does not override `main`/`exports`/`files` (that is pnpm-only, npm/cli#7586), so `scripts/prepare-publish.mjs` rewrites the manifests to the dist shape at publish time. Tests, demos, the Pages build, and local `node --test` runs keep resolving source; the published tarballs resolve dist.
- **Release trigger is the `release/publish` branch carrying `release.json`** (org trigger-branch precedent; no workflow_dispatch tooling exists here). The version must match every package and both csprojs or the run fails. Pull requests run the same jobs as a smoke lane (build, pack, verify, ng-packagr) but never sign (org #38: no TOTP window on PR builds) and never publish.
- **npmjs.org via OIDC trusted publishing**: `id-token: write`, npm CLI >= 11.5.1, no stored tokens; publish order core first so the adapters' dependency exists. The Angular library is built after core's manifest points at dist, because ngc must consume the core declarations rather than the workspace TS source.
- **NuGet follows org #73 exactly**: pack -> sign (`dotnet nuget sign --certificate-fingerprint` with the SHA-256 org secret, Certum SimplySign login on windows-latest) -> verify gate -> GitHub Packages -> GitHub Release (tag + signed nupkgs) -> NuGet.org via `NuGet/login@v1`, no `continue-on-error`, sign failures block publishing, one pipeline at a time (`concurrency: publish`).
- **NuGet.org trusted publishing matches the policy creator, not the owner.** nuget.org's token exchange looks up trusted-publishing policies under the account that created them, so the `NuGet/login@v1` `user` input is the creator's profile name (`larsbuch`), even though the policies and packages belong to the DevelApp organization. The first v0.1.0 attempt (2026-12-03) failed with HTTP 401 ("No matching trust policy owned by user") until the login passed the creator instead of the owner; the endpoint's error hint spells out the requirement.
- **The verification gate is explicit**: `scripts/verify-publish.mjs` runs `npm pack --dry-run --json` for every package and asserts the required tarball entries (including the svelte components and the webcomponents ES bundle), so a broken build fails before anything is published.
