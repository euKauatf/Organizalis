import { useCallback, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { PrefsSync } from "./components/layout/PrefsSync";
import { Splash } from "./components/layout/Splash";
import { ToastProvider } from "./components/ui/Toast";
import { Home } from "./pages/Home";
import { Financeiro } from "./pages/Financeiro";
import { Estudos } from "./pages/Estudos";
import { Alemao } from "./pages/Alemao";
import { Agenda } from "./pages/Agenda";
import { Anotacao } from "./pages/Anotacao";
import { Configuracoes } from "./pages/Configuracoes";

export default function App() {
  const [splashAtivo, setSplashAtivo] = useState(true);
  const fecharSplash = useCallback(() => setSplashAtivo(false), []);

  return (
    <ToastProvider>
      <PrefsSync />
      {splashAtivo && <Splash onFim={fecharSplash} />}
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Home />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/financeiro" element={<Financeiro />} />
            <Route path="/anotacao" element={<Anotacao />} />
            <Route path="/anotacao/:parentId" element={<Anotacao />} />
            <Route path="/estudos" element={<Estudos />} />
            <Route path="/estudos/alemao" element={<Alemao />} />
            <Route path="/configuracoes" element={<Configuracoes />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
