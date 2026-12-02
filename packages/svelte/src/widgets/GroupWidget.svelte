<script lang="ts">
  import { nodeClass } from "../markup.ts";
  import type { GroupWidgetProps } from "../types.ts";

  let { node, value, errors, onChange, children }: GroupWidgetProps = $props();
</script>

<fieldset class={nodeClass("jsf-group", node)}>
  {#if node.label !== undefined}
    <legend class="jsf-legend">{node.label}</legend>
  {/if}
  {@render children()}
  {#if errors.length > 0}
    <ul class="jsf-errors">
      {#each errors as error (error.pointer + ":" + error.keyword + ":" + error.scope)}
        <li class="jsf-error jsf-error-{error.scope}">{error.message}</li>
      {/each}
    </ul>
  {/if}
</fieldset>
