import { lazy, Suspense, useCallback, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { PrefsSync } from "./components/layout/PrefsSync";
import { Protecao } from "./components/layout/Protecao";
import { MoldePasta, PaginaMoldeAnotacoes, PaginaMoldeConfiguracoes, PaginaMoldeFinancas, PaginaMoldeHabitos } from "./components/layout/Moldes";
import { PortaConexao } from "./components/conexao/PortaConexao";
import { PortaConta } from "./components/conta/PortaConta";
import { Splash } from "./components/layout/Splash";
import { ToastProvider } from "./components/ui/Toast";
import { Home } from "./pages/Home";
import { Agenda } from "./pages/Agenda";
import { ESTUDOS_ATIVO } from "./lib/areas";
import { NO_SITE } from "./lib/conta";

const Financeiro = lazy(() => import("./pages/Financeiro").then((m) => ({ default: m.Financeiro })));
const Habitos = lazy(() => import("./pages/Habitos").then((m) => ({ default: m.Habitos })));
const Estudos = lazy(() => import("./pages/Estudos").then((m) => ({ default: m.Estudos })));
const Alemao = lazy(() => import("./pages/Alemao").then((m) => ({ default: m.Alemao })));
const Anotacao = lazy(() => import("./pages/Anotacao").then((m) => ({ default: m.Anotacao })));
const NotaSolta = lazy(() =>
  import("./components/notas-rapidas/NotaSolta").then((m) => ({ default: m.NotaSolta })),
);
const Convite = lazy(() => import("./pages/Convite").then((m) => ({ default: m.Convite })));
const Redefinir = lazy(() => import("./pages/Redefinir").then((m) => ({ default: m.Redefinir })));
const Configuracoes = lazy(() => import("./pages/Configuracoes").then((m) => ({ default: m.Configuracoes })));

const ABERTURA_VISTA = "organizalis-abertura-vista";

export default function App() {
  const [splashAtivo, setSplashAtivo] = useState(
    () => window.location.pathname !== "/nota-rapida" && !sessionStorage.getItem(ABERTURA_VISTA),
  );
  const fecharSplash = useCallback(() => {
    sessionStorage.setItem(ABERTURA_VISTA, "1");
    setSplashAtivo(false);
  }, []);

  return (
    <Protecao telaInteira>
      <ToastProvider>
        <PrefsSync />
        {splashAtivo && <Splash onFim={fecharSplash} />}
        <BrowserRouter>
          <Routes>
            {NO_SITE ? (
              <>
                <Route path="/convite" element={<Suspense fallback={null}><Convite /></Suspense>} />
                <Route path="/redefinir" element={<Suspense fallback={null}><Redefinir /></Suspense>} />
              </>
            ) : (
              <Route path="/nota-rapida" element={<Suspense fallback={null}><NotaSolta /></Suspense>} />
            )}
            <Route element={<PortaConexao><PortaConta><AppShell /></PortaConta></PortaConexao>}>
              <Route path="/" element={<Home />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/financeiro" element={<Suspense fallback={<PaginaMoldeFinancas />}><Financeiro /></Suspense>} />
              <Route path="/habitos" element={<Suspense fallback={<PaginaMoldeHabitos />}><Habitos /></Suspense>} />
              <Route path="/anotacao" element={<Suspense fallback={<PaginaMoldeAnotacoes />}><Anotacao /></Suspense>} />
              <Route path="/anotacao/:parentId" element={<Suspense fallback={<MoldePasta />}><Anotacao /></Suspense>} />
              {ESTUDOS_ATIVO && (
                <>
                  <Route path="/estudos" element={<Suspense fallback={null}><Estudos /></Suspense>} />
                  <Route path="/estudos/alemao" element={<Suspense fallback={null}><Alemao /></Suspense>} />
                </>
              )}
              <Route path="/configuracoes" element={<Suspense fallback={<PaginaMoldeConfiguracoes />}><Configuracoes /></Suspense>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </Protecao>
  );
}
