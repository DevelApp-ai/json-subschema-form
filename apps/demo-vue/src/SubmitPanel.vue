<script setup lang="ts">
import { ref } from "vue";
import type { SubmitResult } from "@json-subschema-form/core";
import { useEngine } from "@json-subschema-form/vue";

const engine = useEngine();
const result = ref<SubmitResult | null>(null);
</script>

<template>
  <div class="submit-panel">
    <button type="button" @click="result = engine.submit()">Submit</button>
    <pre
      v-if="result !== null"
      :class="result.ok ? 'result result-ok' : 'result result-error'"
      >{{ JSON.stringify(result, null, 2) }}</pre
    >
  </div>
</template>
