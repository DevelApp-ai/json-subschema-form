import { render } from "solid-js/web";
import { App } from "./App.tsx";
import "./demo.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("demo-solid: missing #root element");
}
render(() => <App />, root);
