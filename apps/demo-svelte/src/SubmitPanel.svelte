<script lang="ts">
  import type { Snippet } from "svelte";
  import type { SubmitResult } from "@json-subschema-form/core";
  import { useEngine } from "@json-subschema-form/svelte";

  let { children }: { children?: Snippet } = $props();
  const engine = useEngine();
  let result: SubmitResult | null = $state(null);
</script>

<div class="submit-panel">
  <button type="button" onclick={() => { result = engine.submit(); }}>Submit</button>
  {#if result !== null}
    <pre class={result.ok ? "result result-ok" : "result result-error"}>{JSON.stringify(result, null, 2)}</pre>
  {/if}
</div>
{@render children?.()}
