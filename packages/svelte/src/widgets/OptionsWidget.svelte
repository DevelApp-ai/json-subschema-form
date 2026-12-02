<script lang="ts">
  import { nodeClass } from "../markup.ts";
  import type { OptionsWidgetProps } from "../types.ts";

  let { node, value, errors, onChange, options, branch }: OptionsWidgetProps = $props();
</script>

<fieldset class={nodeClass("jsf-options", node)}>
  {#if node.label !== undefined}
    <legend class="jsf-legend">{node.label}</legend>
  {/if}
  <p class="jsf-hint">Fill in the branch that applies.</p>
  {#each options as option, index (option.id)}
    <div class="jsf-branch">
      <h4 class="jsf-branch-title">{option.label ?? `Option ${index + 1}`}</h4>
      {@render branch(index)}
    </div>
  {/each}
  {#if errors.length > 0}
    <ul class="jsf-errors">
      {#each errors as error (error.pointer + ":" + error.keyword + ":" + error.scope)}
        <li class="jsf-error jsf-error-{error.scope}">{error.message}</li>
      {/each}
    </ul>
  {/if}
</fieldset>
