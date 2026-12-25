import type { KeyboardEvent, ReactNode } from "react";

interface Opcao<T> {
  id: T;
  rotulo: string;
  icone?: ReactNode;
  desativada?: boolean;
  corAtiva?: string;
}

const PASSOS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

function navegarComSetas(e: KeyboardEvent<HTMLElement>) {
  const botoes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  const atual = botoes.findIndex((b) => b === document.activeElement);
  if (atual < 0) return;
  const passo = PASSOS[e.key];
  const destino =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? botoes.length - 1
        : passo
          ? (atual + passo + botoes.length) % botoes.length
          : -1;
  if (destino < 0) return;
  e.preventDefault();
  e.stopPropagation();
  botoes[destino].focus();
  botoes[destino].click();
}

function Segmentos<T extends string | number>({
  papel,
  rotulo,
  opcoes,
  atual,
  aoMudar,
  cheia,
  pequeno,
  className = "",
}: {
  papel: "abas" | "escolha";
  rotulo?: string;
  opcoes: Opcao<T>[];
  atual: T;
  aoMudar: (id: T) => void;
  cheia?: boolean;
  pequeno?: boolean;
  className?: string;
}) {
  const abas = papel === "abas";
  const temAtiva = opcoes.some((o) => o.id === atual);
  return (
    <div
      role={abas ? "tablist" : "radiogroup"}
      aria-label={rotulo}
      onKeyDown={navegarComSetas}
      className={`sem-barra flex max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1 ${
        cheia ? "w-full" : "w-full sm:w-fit"
      } ${className}`}
    >
      {opcoes.map((o, i) => {
        const ativa = o.id === atual;
        return (
          <button
            key={o.id}
            type="button"
            role={abas ? "tab" : "radio"}
            aria-selected={abas ? ativa : undefined}
            aria-checked={abas ? undefined : ativa}
            tabIndex={ativa || (!temAtiva && i === 0) ? 0 : -1}
            disabled={o.desativada}
            onClick={() => aoMudar(o.id)}
            className={`flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors focus-visible:-outline-offset-2! disabled:opacity-40 ${
              cheia ? "min-w-0 flex-1 basis-0" : "shrink-0 grow sm:grow-0"
            } ${pequeno ? "min-h-10 px-3 text-xs mouse:min-h-8" : "min-h-10 px-3.5 text-sm"} ${
              ativa
                ? `bg-segmento shadow-[0_1px_2px_rgb(0_0_0/0.08)] ${o.corAtiva ?? "text-ink"}`
                : "text-ink-2 enabled:hover:text-ink"
            }`}
          >
            {o.icone}
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}

export function Seletor<T extends string | number>(props: {
  rotulo: string;
  opcoes: Opcao<T>[];
  atual: T;
  aoMudar: (id: T) => void;
  cheia?: boolean;
  pequeno?: boolean;
  className?: string;
}) {
  return <Segmentos papel="escolha" {...props} />;
}

export function Abas<T extends string>({
  abas,
  ...resto
}: {
  abas: Opcao<T>[];
  rotulo?: string;
  atual: T;
  aoMudar: (id: T) => void;
  cheia?: boolean;
}) {
  return <Segmentos papel="abas" opcoes={abas} {...resto} />;
}
