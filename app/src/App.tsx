import { lazy, Suspense, useCallback, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { PrefsSync } from "./components/layout/PrefsSync";
import { Splash } from "./components/layout/Splash";
import { ToastProvider } from "./components/ui/Toast";
import { Home } from "./pages/Home";
import { Agenda } from "./pages/Agenda";

const Financeiro = lazy(() => import("./pages/Financeiro").then((m) => ({ default: m.Financeiro })));
const Estudos = lazy(() => import("./pages/Estudos").then((m) => ({ default: m.Estudos })));
const Alemao = lazy(() => import("./pages/Alemao").then((m) => ({ default: m.Alemao })));
const Anotacao = lazy(() => import("./pages/Anotacao").then((m) => ({ default: m.Anotacao })));
const NotaSolta = lazy(() =>
  import("./components/notas-rapidas/NotaSolta").then((m) => ({ default: m.NotaSolta })),
);
const Configuracoes = lazy(() => import("./pages/Configuracoes").then((m) => ({ default: m.Configuracoes })));

export default function App() {
  const [splashAtivo, setSplashAtivo] = useState(() => window.location.pathname !== "/nota-rapida");
  const fecharSplash = useCallback(() => setSplashAtivo(false), []);

  return (
    <ToastProvider>
      <PrefsSync />
      {splashAtivo && <Splash onFim={fecharSplash} />}
      <BrowserRouter>
        <Routes>
          <Route path="/nota-rapida" element={<Suspense fallback={null}><NotaSolta /></Suspense>} />
          <Route element={<AppShell />}>
            <Route path="/" element={<Home />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/financeiro" element={<Suspense fallback={null}><Financeiro /></Suspense>} />
            <Route path="/anotacao" element={<Suspense fallback={null}><Anotacao /></Suspense>} />
            <Route path="/anotacao/:parentId" element={<Suspense fallback={null}><Anotacao /></Suspense>} />
            <Route path="/estudos" element={<Suspense fallback={null}><Estudos /></Suspense>} />
            <Route path="/estudos/alemao" element={<Suspense fallback={null}><Alemao /></Suspense>} />
            <Route path="/configuracoes" element={<Suspense fallback={null}><Configuracoes /></Suspense>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
