import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so the built demo works under any subpath (GitHub Pages
// serves this repo at /json-subschema-form/).
export default defineConfig({
  base: "./",
  plugins: [react()],
});
