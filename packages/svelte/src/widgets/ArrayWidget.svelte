<script lang="ts">
  import { nodeClass } from "../markup.ts";
  import { defaultItemValue } from "../adapter.ts";
  import type { ArrayWidgetProps } from "../types.ts";

  let { node, value, errors, onChange, operations, itemNode, item }: ArrayWidgetProps = $props();
  const items = $derived(Array.isArray(value) ? (value as unknown[]) : []);

  /** M7: engine ops are preferred; the clone-based append stays as fallback. */
  function add(): void {
    if (operations !== undefined) {
      operations.addItem();
      return;
    }
    onChange([...items, defaultItemValue(itemNode)]);
  }
</script>

<fieldset class={nodeClass("jsf-array", node)}>
  {#if node.label !== undefined}
    <legend class="jsf-legend">{node.label} ({items.length})</legend>
  {/if}
  {#each items as _, index (index)}
    <div class="jsf-item">
      {@render item(index)}
      <div class="jsf-item-controls">
        <button
          type="button"
          class="jsf-move-up"
          disabled={index === 0}
          onclick={() => operations?.moveItem(index, index - 1)}>Move up</button>
        <button
          type="button"
          class="jsf-move-down"
          disabled={index === items.length - 1}
          onclick={() => operations?.moveItem(index, index + 1)}>Move down</button>
        <button type="button" class="jsf-remove" onclick={() => operations?.removeItem(index)}>Remove</button>
      </div>
    </div>
  {/each}
  <button type="button" class="jsf-add" onclick={add}>Add item</button>
  {#if errors.length > 0}
    <ul class="jsf-errors">
      {#each errors as error (error.pointer + ":" + error.keyword + ":" + error.scope)}
        <li class="jsf-error jsf-error-{error.scope}">{error.message}</li>
      {/each}
    </ul>
  {/if}
</fieldset>
