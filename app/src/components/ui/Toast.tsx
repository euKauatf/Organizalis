import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type TipoToast = "sucesso" | "erro";
interface ToastItem {
  id: number;
  texto: string;
  tipo: TipoToast;
}

const ToastCtx = createContext<(texto: string, tipo?: TipoToast) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [itens, setItens] = useState<ToastItem[]>([]);

  const mostrar = useCallback((texto: string, tipo: TipoToast = "sucesso") => {
    const id = Date.now() + Math.random();
    setItens((l) => [...l.slice(-2), { id, texto, tipo }]);
    setTimeout(() => setItens((l) => l.filter((t) => t.id !== id)), tipo === "erro" ? 5000 : 2800);
  }, []);

  return (
    <ToastCtx.Provider value={mostrar}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-[calc(var(--folga-baixo,0px)+1.5rem)] left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none w-[min(92vw,440px)]"
      >
        {itens.map((t) => (
          <div
            key={t.id}
            role={t.tipo === "erro" ? "alert" : "status"}
            className={`anim-pop pointer-events-auto flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-soft border ${
              t.tipo === "erro"
                ? "bg-bad-soft text-bad border-bad/25"
                : "bg-leaf text-leaf-ink border-transparent"
            }`}
          >
            {t.tipo === "erro" ? (
              <AlertCircle size={18} className="shrink-0 mt-px" />
            ) : (
              <CheckCircle2 size={18} className="shrink-0 mt-px" />
            )}
            <span>{t.texto}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastCtx);
}
