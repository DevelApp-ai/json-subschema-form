import "zone.js";
import "@angular/compiler";
import { bootstrapApplication } from "@angular/platform-browser";
import { RootComponent } from "./app.component.ts";

// JIT mode: zone.js drives change detection and @angular/compiler compiles
// the inline templates at runtime, so the esbuild bundle is all this demo
// needs (no Angular CLI, no AOT step).
bootstrapApplication(RootComponent).catch((error) => {
  console.error(error);
});
