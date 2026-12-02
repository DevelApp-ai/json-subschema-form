import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// Relative base so the built demo works under any subpath (GitHub Pages
// serves this repo at /json-subschema-form/).
export default defineConfig({
  base: "./",
  plugins: [svelte()],
});
