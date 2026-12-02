import { build } from "esbuild";

/**
 * Plain esbuild bundle: the adapter ships source, so the demo compiles it
 * together with the core. JIT mode - zone.js and @angular/compiler are
 * imported in main.ts and the components use inline templates - so no
 * Angular CLI or AOT step is involved; this is the same "consumers compile"
 * contract as the other TS adapters.
 */
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2020",
  outfile: "dist/app.js",
  sourcemap: false,
  tsconfig: "tsconfig.json",
  logLevel: "info",
});
