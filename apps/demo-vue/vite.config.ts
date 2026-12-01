import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Relative base so the built demo works under any subpath.
export default defineConfig({
  base: "./",
  plugins: [vue()],
});
