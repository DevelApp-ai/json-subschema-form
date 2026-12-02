<script lang="ts">
  import { fieldClass, fieldUi, labelText } from "../markup.ts";
  import type { FieldWidgetProps } from "../types.ts";

  let { node, value, errors, onChange }: FieldWidgetProps = $props();
  const ui = $derived(fieldUi(node));
  const bounds = $derived(
    node.schema as { minimum?: number; maximum?: number; multipleOf?: number },
  );
</script>

<label class={fieldClass("jsf-field", ui.classNames)}>
  <span class="jsf-label">{labelText(node)}{node.required ? " *" : ""}</span>
  <input
    class="jsf-input"
    type="range"
    min={typeof bounds.minimum === "number" ? bounds.minimum : undefined}
    max={typeof bounds.maximum === "number" ? bounds.maximum : undefined}
    step={typeof bounds.multipleOf === "number" ? bounds.multipleOf : undefined}
    value={typeof value === "number" ? String(value) : ""}
    oninput={(event) => {
      const raw = event.currentTarget.value;
      onChange(raw === "" ? undefined : Number(raw));
    }} />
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
