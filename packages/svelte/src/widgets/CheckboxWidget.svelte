<script lang="ts">
  import { fieldClass, fieldUi, labelText } from "../markup.ts";
  import type { FieldWidgetProps } from "../types.ts";

  let { node, value, errors, onChange }: FieldWidgetProps = $props();
  const ui = $derived(fieldUi(node));
</script>

<label class={fieldClass("jsf-field jsf-field-boolean", ui.classNames)}>
  <input
    class="jsf-input"
    type="checkbox"
    checked={value === true}
    onchange={(event) => onChange(event.currentTarget.checked)} />
  <span class="jsf-label">{labelText(node)}{node.required ? " *" : ""}</span>
  {#if errors.length > 0}
    <ul class="jsf-errors">
      {#each errors as error (error.pointer + ":" + error.keyword + ":" + error.scope)}
        <li class="jsf-error jsf-error-{error.scope}">{error.message}</li>
      {/each}
    </ul>
  {/if}
</label>
