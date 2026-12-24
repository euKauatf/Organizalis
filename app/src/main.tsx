import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { estaNoDesktop } from "./components/notas-rapidas/desktop";
import { lerSituacaoConta } from "./lib/conexao";
import { acertarModo, guardarChaveDoApp } from "./lib/conta";
import { prepararInstalacao } from "./lib/instalacao";
import { aplicarPrefs, lerPrefs } from "./lib/prefs";

/** Devolve false se a página vai recarregar, por ter aberto no modo errado. */
async function combinarComOApp(): Promise<boolean> {
  if (!estaNoDesktop()) return true;
  try {
    const { ligada, chave } = await lerSituacaoConta();
    guardarChaveDoApp(chave);
    if (acertarModo(ligada ? "conta" : "banco")) return true;
    window.location.reload();
    return false;
  } catch {
    // O app de desenvolvimento ainda não foi recompilado: ele só tem a ligação direta.
    return true;
  }
}

aplicarPrefs(lerPrefs());
prepararInstalacao();

combinarComOApp().then((pode) => {
  if (!pode) return;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
