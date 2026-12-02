<script lang="ts">
  import { fieldClass, fieldUi, labelText } from "../markup.ts";
  import type { FieldWidgetProps } from "../types.ts";

  let { node, value, errors, onChange }: FieldWidgetProps = $props();
  const ui = $derived(fieldUi(node));
  const options = $derived(Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : []);
</script>

<label class={fieldClass("jsf-field", ui.classNames)}>
  <span class="jsf-label">{labelText(node)}{node.required ? " *" : ""}</span>
  <select
    class="jsf-input"
    value={typeof value === "string" ? value : ""}
    onchange={(event) => onChange(event.currentTarget.value)}>
    <option value=""></option>
    {#each options as option (String(option))}
      <option value={String(option)}>{String(option)}</option>
    {/each}
  </select>
  {#if ui.help !== undefined}
    <p class="jsf-help">{ui.help}</p>
  {/if}
  {#if errors.length > 0}
    <ul class="jsf-errors">
      {#each errors as error (error.pointer + ":" + error.keyword + ":" + error.scope)}
        <li class="jsf-error jsf-error-{error.scope}">{error.message}</li>
      {/each}
    </ul>
  {/if}
</label>
