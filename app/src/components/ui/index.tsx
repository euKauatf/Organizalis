import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Loader2, ChevronLeft, ChevronRight } from "lucide-react";

type Variante = "primario" | "secundario" | "fantasma" | "perigo";

const estilos: Record<Variante, string> = {
  primario: "bg-accent text-accent-ink hover:bg-accent-hover",
  secundario: "bg-surface text-ink border border-line hover:bg-surface-2",
  fantasma: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  perigo: "bg-bad text-white hover:brightness-95",
};

export function Botao({
  variante = "primario",
  tamanho = "md",
  carregando,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  tamanho?: "sm" | "md";
  carregando?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || carregando}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${
        tamanho === "sm" ? "text-sm px-3 py-1.5" : "px-4 py-2.5"
      } ${estilos[variante]} ${className}`}
    >
      {carregando && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function BotaoIcone({
  rotulo,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      {...props}
      className={`inline-grid place-items-center h-11 w-11 md:h-9 md:w-9 rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2 transition-colors ${className}`}
    >
      {children}
    </button>
  );
}

export function Campo({
  rotulo,
  dica,
  children,
  className = "",
}: {
  rotulo: string;
  dica?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-semibold text-ink-2 mb-1.5">{rotulo}</span>
      {children}
      {dica && <span className="block text-xs text-ink-3 mt-1">{dica}</span>}
    </label>
  );
}

export function Modal({
  aberto,
  aoFechar,
  titulo,
  children,
  largura = "max-w-md",
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  largura?: string;
}) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);

  useEffect(() => {
    fechar.current = aoFechar;
  });

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && fechar.current();
    window.addEventListener("keydown", onKey);
    const espera = setTimeout(() => {
      const caixa = painel.current;
      if (!caixa || caixa.contains(document.activeElement)) return;
      const alvo =
        caixa.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select") ??
        caixa.querySelector<HTMLElement>("button:not([data-fechar])");
      alvo?.focus();
    }, 10);
    return () => {
      clearTimeout(espera);
      window.removeEventListener("keydown", onKey);
      anterior?.focus?.();
    };
  }, [aberto]);

  if (!aberto) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-leaf/45 backdrop-blur-[2px] anim-fade"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={`anim-pop w-full ${largura} bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-soft max-h-[92vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-2">
          <h2 id={id} className="section-title text-xl">
            {titulo}
          </h2>
          <BotaoIcone rotulo="Fechar" onClick={aoFechar} data-fechar>
            <X size={18} />
          </BotaoIcone>
        </div>
        <div className="px-6 pb-6 pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Confirmar({
  aberto,
  titulo,
  texto,
  acao = "Apagar",
  aoConfirmar,
  aoCancelar,
}: {
  aberto: boolean;
  titulo: string;
  texto?: string;
  acao?: string;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  return (
    <Modal aberto={aberto} aoFechar={aoCancelar} titulo={titulo} largura="max-w-sm">
      {texto && <p className="text-ink-2 mb-5">{texto}</p>}
      <div className="flex gap-2 justify-end">
        <Botao variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao variante="perigo" onClick={aoConfirmar}>
          {acao}
        </Botao>
      </div>
    </Modal>
  );
}

export function CabecalhoPagina({
  titulo,
  subtitulo,
  acoes,
  voltar,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  acoes?: React.ReactNode;
  voltar?: React.ReactNode;
}) {
  return (
    <header className="anim-rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-7">
      <div className="min-w-0">
        {voltar}
        <h1 className="page-title text-ink">{titulo}</h1>
        {subtitulo && <p className="text-ink-2 mt-2.5 text-[15px] max-w-prose">{subtitulo}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </header>
  );
}

export function Painel({
  children,
  className = "",
  as: Tag = "section",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
  id?: string;
}) {
  return (
    <Tag id={id} className={`bg-surface border border-line rounded-2xl ${className}`}>{children}</Tag>
  );
}

export function Abas<T extends string>({
  abas,
  atual,
  aoMudar,
}: {
  abas: { id: T; rotulo: string; icone?: React.ReactNode }[];
  atual: T;
  aoMudar: (id: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 p-1 bg-surface-2 rounded-xl w-full sm:w-fit overflow-x-auto"
    >
      {abas.map((a) => (
        <button
          key={a.id}
          type="button"
          role="tab"
          aria-selected={atual === a.id}
          onClick={() => aoMudar(a.id)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
            atual === a.id
              ? "bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
              : "text-ink-2 hover:text-ink"
          }`}
        >
          {a.icone}
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}

export function Paginacao({
  pagina,
  total,
  aoMudar,
}: {
  pagina: number;
  total: number;
  aoMudar: (pagina: number) => void;
}) {
  if (total <= 1) return null;
  return (
    <nav aria-label="Paginação" className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
      <Botao variante="fantasma" tamanho="sm" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)}>
        <ChevronLeft size={16} /> Anterior
      </Botao>
      <span className="text-sm text-ink-3 tabular">
        Página {pagina} de {total}
      </span>
      <Botao variante="fantasma" tamanho="sm" disabled={pagina >= total} onClick={() => aoMudar(pagina + 1)}>
        Próxima <ChevronRight size={16} />
      </Botao>
    </nav>
  );
}

export function Vazio({
  icone,
  titulo,
  texto,
  acao,
}: {
  icone?: React.ReactNode;
  titulo: string;
  texto?: string;
  acao?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-10">
      {icone && <div className="text-ink-3 mb-3">{icone}</div>}
      <p className="font-semibold text-ink">{titulo}</p>
      {texto && <p className="text-sm text-ink-3 mt-1 max-w-sm">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function AvisoErro({ texto, aoTentar }: { texto: string; aoTentar?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bad/25 bg-bad-soft text-bad px-4 py-3 text-sm font-medium">
      <span>{texto}</span>
      {aoTentar && (
        <button onClick={aoTentar} className="underline underline-offset-2 font-semibold">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Esqueleto({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-surface-2 animate-pulse ${className}`} />;
}

export function Progresso({ valor, cor = "bg-accent" }: { valor: number; cor?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${cor} transition-[width] duration-700`} style={{ width: `${v}%` }} />
    </div>
  );
}
