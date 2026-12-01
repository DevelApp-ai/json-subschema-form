import { createApp } from "vue";
import App from "./App.vue";
import "./demo.css";

const root = document.getElementById("app");
if (root === null) {
  throw new Error("demo-vue: missing #app element");
}
createApp(App).mount(root);
