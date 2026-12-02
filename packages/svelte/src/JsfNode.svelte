<script lang="ts">
  import { getContext } from "svelte";
  import { findNodeById, getPointer } from "@json-subschema-form/core";
  import { FormContextKey, type FormContext, type FormContextValue } from "./context.ts";
  import { bindArrayOperations } from "./adapter.ts";
  import JsfNode from "./JsfNode.svelte";

  /**
   * Renders one subschema node: subscribes per node through the core's
   * store factory (version counter feeding a $state), then delegates
   * entirely to the widget registry. Structural nodes pass pre-rendered
   * JsfNode snippets; leaf nodes pass the data slice. No schema parsing,
   * validation, or data mutation happens here. Port of SubFormLogic.
   */
  let { nodeId }: { nodeId: string } = $props();

  const contextThunk = getContext<FormContext | undefined>(FormContextKey);
  if (contextThunk === undefined) {
    throw new Error(
      "json-subschema-form: no JsfForm ancestor. Wrap your components in <JsfForm>.",
    );
  }
  // The thunk keeps the context live: a rebuilt engine (new schema identity)
  // reaches this node, mirroring the Vue adapter's shallowRef inject.
  const context = $derived<FormContextValue>(contextThunk());

  let version = $state(0);
  $effect(() => {
    const store = context.getNodeStore(nodeId);
    version = store.getVersion();
    return store.subscribe(() => {
      version = store.getVersion();
    });
  });

  const node = $derived(findNodeById(context.engine.getTree(), nodeId)!);
  const value = $derived.by(() => {
    void version;
    return getPointer(context.engine.peek(), node.pointer);
  });
  const errors = $derived.by(() => {
    void version;
    return context.engine.getErrors().filter((error) => error.nodeId === nodeId);
  });
  const visibleBranches = $derived.by(() => {
    void version;
    return (node.options ?? []).filter((option) => option.ui.hidden !== true);
  });
  const visibleChildren = $derived.by(() => {
    void version;
    return node.children.filter((child) => child.ui.hidden !== true);
  });

  function onChange(next: unknown): void {
    context.engine.change(node.pointer, next);
  }
  const operations = $derived(bindArrayOperations(context.engine, node.pointer));
</script>

{#if node.ui.hidden !== true}
  {#if node.kind === "options"}
    <svelte:component this={context.widgets.options ?? context.widgets.group} {node} {value} {errors} {onChange} options={visibleBranches}>
      {#snippet branch(index: number)}
        <JsfNode nodeId={visibleBranches[index].id} />
      {/snippet}
    </svelte:component>
  {:else if node.kind === "array"}
    <svelte:component this={context.widgets.array} {node} {value} {errors} {onChange} {operations} itemNode={node.itemNode}>
      {#snippet item(index: number)}
        {#if node.itemNode !== undefined && node.itemNode.ui.kind === "field"}
          {@const itemPointer = `${node.pointer}/${index}`}
          <svelte:component
            this={context.widgets[node.itemNode.ui.widget] ?? context.widgets.text}
            node={node.itemNode}
            value={Array.isArray(value) ? (value as unknown[])[index] : undefined}
            errors={errors.filter((error) => error.pointer === itemPointer)}
            onChange={(itemValue: unknown) => {
              const items = Array.isArray(value) ? [...(value as unknown[])] : [];
              items[index] = itemValue;
              onChange(items);
            }} />
        {/if}
      {/snippet}
    </svelte:component>
  {:else if node.kind === "object"}
    <svelte:component this={context.widgets.group} {node} {value} {errors} {onChange}>
      {#snippet children()}
        {#each visibleChildren as child (child.id)}
          <JsfNode nodeId={child.id} />
        {/each}
      {/snippet}
    </svelte:component>
  {:else}
    <svelte:component
      this={context.widgets[node.ui.kind === "field" ? node.ui.widget : "text"] ?? context.widgets.text}
      {node} {value} {errors} {onChange} />
  {/if}
{/if}
