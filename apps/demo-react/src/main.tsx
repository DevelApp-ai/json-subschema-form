import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./demo.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("demo-react: missing #root element");
}
createRoot(root).render(<App />);
