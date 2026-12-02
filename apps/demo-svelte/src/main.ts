import { mount } from "svelte";
import App from "./App.svelte";
import "./demo.css";

const target = document.getElementById("app");
if (target === null) {
  throw new Error("demo-svelte: missing #app element");
}
mount(App, { target });
