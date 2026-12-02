<script lang="ts">
  import type { Snippet } from "svelte";
  import type { JsonSchema } from "@json-subschema-form/core";
  import { createFormEngine } from "@json-subschema-form/core";
  import { buildFormContext, provideFormContext } from "./context.ts";
  import type { PartialWidgetRegistry } from "./types.ts";
  import JsfNode from "./JsfNode.svelte";

  /**
   * Creates the engine (single source of truth), exposes it via context,
   * and renders the subschema tree. Change the identity of
   * `schema`/`initialData`/`uiSchema`/`widgets` to build a new engine;
   * the {#key} block remounts the tree against it. Port of FormLogic.
   */
  interface Props {
    schema: JsonSchema;
    initialData?: unknown;
    /** Pointer-keyed, render-only UISchema rules; see UiRule in the core. */
    uiSchema?: Record<string, unknown>;
    /** Override or extend the default widget registry. */
    widgets?: PartialWidgetRegistry;
    /** Rendered after the form tree, e.g. a submit button using useEngine(). */
    children?: Snippet;
  }

  let { schema, initialData, uiSchema, widgets, children }: Props = $props();

  const context = $derived(buildFormContext(createFormEngine(schema, initialData, { uiSchema }), widgets));
  provideFormContext(() => context);
</script>

{#key context.engine}
  <JsfNode nodeId={context.engine.getTree().id} />
{/key}
{@render children?.()}
