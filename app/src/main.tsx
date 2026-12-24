import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { prepararInstalacao } from "./lib/instalacao";
import { aplicarPrefs, lerPrefs } from "./lib/prefs";

aplicarPrefs(lerPrefs());
prepararInstalacao();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
