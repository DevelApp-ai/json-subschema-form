/**
 * Ambient module declaration for .svelte imports, so `tsc` (the dist build
 * and plain TS consumers) can type-check the adapter's component imports.
 * svelte-check resolves .svelte natively and ignores this fallback; the
 * compiled widgets live in dist/ next to the emitted JS (Svelte library
 * convention: publish .svelte sources, consumers compile them).
 */
declare module "*.svelte" {
  import type { Component } from "svelte";
  const component: Component<any, any, any>;
  export default component;
}
