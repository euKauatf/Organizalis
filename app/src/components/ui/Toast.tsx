import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type TipoToast = "sucesso" | "erro";
interface AcaoToast {
  rotulo: string;
  aoClicar: () => void;
}
interface ToastItem {
  id: number;
  texto: string;
  tipo: TipoToast;
  acao?: AcaoToast;
}

const SAIDA_MS = 160;

const ToastCtx = createContext<(texto: string, tipo?: TipoToast, acao?: AcaoToast) => void>(() => {});

function Aviso({ item, fechar }: { item: ToastItem; fechar: (id: number) => void }) {
  const { id, texto, tipo, acao } = item;
  const [parado, setParado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const duracao = acao ? 10000 : tipo === "erro" ? 5000 : 2800;

  useEffect(() => {
    if (parado || saindo) return;
    const prazo = setTimeout(() => setSaindo(true), duracao);
    return () => clearTimeout(prazo);
  }, [parado, saindo, duracao]);

  useEffect(() => {
    if (!saindo) return;
    const prazo = setTimeout(() => fechar(id), SAIDA_MS);
    return () => clearTimeout(prazo);
  }, [saindo, fechar, id]);

  return (
    <div
      role={tipo === "erro" ? "alert" : "status"}
      onPointerEnter={() => setParado(true)}
      onPointerLeave={(e) => setParado(e.currentTarget.contains(document.activeElement))}
      onFocus={() => setParado(true)}
      onBlur={() => setParado(false)}
      className={`${saindo ? "anim-sumir pointer-events-none" : "anim-pop pointer-events-auto"} flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-soft border ${
        tipo === "erro" ? "bg-bad-soft text-bad border-bad/25" : "bg-leaf text-leaf-ink border-transparent"
      }`}
    >
      {tipo === "erro" ? (
        <AlertCircle size={18} className="shrink-0 mt-px" />
      ) : (
        <CheckCircle2 size={18} className="shrink-0 mt-px" />
      )}
      <span>{texto}</span>
      {acao && (
        <button
          type="button"
          onClick={() => {
            setSaindo(true);
            acao.aoClicar();
          }}
          className="-my-3 -mr-2 ml-1 min-h-11 shrink-0 rounded-lg px-2 font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-current!"
        >
          {acao.rotulo}
        </button>
      )}
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [itens, setItens] = useState<ToastItem[]>([]);

  const mostrar = useCallback((texto: string, tipo: TipoToast = "sucesso", acao?: AcaoToast) => {
    const id = Date.now() + Math.random();
    setItens((l) => [...l.slice(-2), { id, texto, tipo, acao }]);
  }, []);
  const fechar = useCallback((id: number) => setItens((l) => l.filter((t) => t.id !== id)), []);

  return (
    <ToastCtx.Provider value={mostrar}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-[calc(5rem+var(--folga-painel,0px)+env(safe-area-inset-bottom))] md:bottom-[calc(var(--folga-baixo,0px)+1.5rem)] left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none w-[min(92vw,440px)]"
      >
        {itens.map((t) => (
          <Aviso key={t.id} item={t} fechar={fechar} />
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastCtx);
}
