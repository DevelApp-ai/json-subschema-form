<script lang="ts">
  import { fieldClass, fieldUi, labelText } from "../markup.ts";
  import type { FieldWidgetProps } from "../types.ts";

  let { node, value, errors, onChange }: FieldWidgetProps = $props();
  const ui = $derived(fieldUi(node));
  const options = $derived(Array.isArray(node.schema.enum) ? (node.schema.enum as unknown[]) : []);
</script>

<fieldset class={fieldClass("jsf-field jsf-field-radio", ui.classNames)}>
  <legend class="jsf-legend">{labelText(node)}{node.required ? " *" : ""}</legend>
  <div class="jsf-radios">
    {#each options as option (String(option))}
      <label class="jsf-radio-option">
        <input
          class="jsf-input"
          type="radio"
          name={node.id}
          value={String(option)}
          checked={value === String(option)}
          onchange={() => onChange(String(option))} />
        <span>{String(option)}</span>
      </label>
    {/each}
  </div>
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
</fieldset>
