import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Loader2, ChevronLeft, ChevronRight } from "lucide-react";

import { animarSaida } from "./saida";

export { Abas, Seletor } from "./Seletor";

type Variante = "primario" | "secundario" | "fantasma" | "perigo";

const estilos: Record<Variante, string> = {
  primario: "bg-accent text-accent-ink hover:bg-accent-hover",
  secundario: "bg-surface text-ink border border-line hover:bg-surface-2",
  fantasma: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  perigo: "bg-bad text-bad-ink hover:brightness-95",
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
        tamanho === "sm" ? "text-sm px-3 py-1.5 toque:min-h-10" : "px-4 py-2.5 toque:min-h-11"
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
      className={`inline-grid place-items-center h-11 w-11 mouse:h-9 mouse:w-9 rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2 transition-colors ${className}`}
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

const FOCAVEIS =
  'a[href], button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex]';

function prenderFoco(e: KeyboardEvent, caixa: HTMLElement) {
  const itens = Array.from(caixa.querySelectorAll<HTMLElement>(FOCAVEIS)).filter(
    (el) => el.tabIndex >= 0 && el.checkVisibility(),
  );
  if (itens.length === 0) {
    e.preventDefault();
    return;
  }
  const atual = document.activeElement;
  const dentro = caixa.contains(atual) && atual !== caixa;
  const borda = e.shiftKey ? itens[0] : itens[itens.length - 1];
  if (dentro && atual !== borda) return;
  e.preventDefault();
  (e.shiftKey ? itens[itens.length - 1] : itens[0]).focus();
}

interface JanelaProps {
  aoFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  largura?: string;
}

export function Modal({ aberto, ...janela }: JanelaProps & { aberto: boolean }) {
  return aberto ? <Janela {...janela} /> : null;
}

function Janela({ aoFechar, titulo, children, largura = "max-w-md" }: JanelaProps) {
  const id = useId();
  const [anterior] = useState(() => document.activeElement as HTMLElement | null);
  const painel = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);

  useEffect(() => {
    fechar.current = aoFechar;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const caixa = painel.current;
      const abertas = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (!caixa || abertas[abertas.length - 1] !== caixa) return;
      if (e.key === "Escape") fechar.current();
      if (e.key === "Tab") prenderFoco(e, caixa);
    };
    window.addEventListener("keydown", onKey);
    const espera = setTimeout(() => {
      const caixa = painel.current;
      if (!caixa || caixa.contains(document.activeElement)) return;
      if (window.matchMedia("(pointer: coarse)").matches) return caixa.focus();
      const alvo =
        caixa.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select") ??
        caixa.querySelector<HTMLElement>("button:not([data-fechar])");
      (alvo ?? caixa).focus();
    }, 10);
    return () => {
      clearTimeout(espera);
      window.removeEventListener("keydown", onKey);
      anterior?.focus?.();
    };
  }, [anterior]);

  useLayoutEffect(() => {
    const caixa = painel.current;
    const camada = caixa?.parentElement;
    if (!caixa || !camada) return;
    const inicio = performance.now();
    let rolagem = 0;
    const guardar = () => {
      rolagem = caixa.scrollTop;
    };
    caixa.addEventListener("scroll", guardar, { passive: true });
    return () => {
      caixa.removeEventListener("scroll", guardar);
      if (performance.now() - inicio > 100) animarSaida(camada, rolagem);
    };
  }, []);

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
        tabIndex={-1}
        className={`outline-none anim-janela w-full ${largura} bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-soft max-h-[92dvh] overflow-y-auto overscroll-contain scroll-pt-16 scroll-pb-24`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-surface px-6 pt-5 pb-2">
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

export function RodapeModal({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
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
  subtituloNoCelular = false,
  acoesAoLado = false,
  acoes,
  voltar,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  subtituloNoCelular?: boolean;
  acoesAoLado?: boolean;
  acoes?: React.ReactNode;
  voltar?: React.ReactNode;
}) {
  return (
    <header
      className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-5 sm:pb-7 ${
        acoesAoLado ? "max-sm:flex-nowrap max-sm:items-start max-sm:gap-x-3" : ""
      }`}
    >
      <div className="min-w-0">
        {voltar}
        <h1 className="page-title text-ink">{titulo}</h1>
        {subtitulo && (
          <p className={`text-ink-2 mt-2.5 text-corpo max-w-prose ${subtituloNoCelular ? "" : "max-sm:hidden"}`}>
            {subtitulo}
          </p>
        )}
      </div>
      {acoes && (
        <div className={`flex flex-wrap items-center gap-2 ${acoesAoLado ? "shrink-0" : "max-sm:w-full"}`}>{acoes}</div>
      )}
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
        <button onClick={aoTentar} className="-my-2 py-2 underline underline-offset-2 font-semibold">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Esqueleto({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-surface-2 animate-pulse motion-reduce:animate-none ${className}`} />;
}

export function Progresso({ valor, cor = "bg-accent" }: { valor: number; cor?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${cor} transition-[width] duration-700`} style={{ width: `${v}%` }} />
    </div>
  );
}
