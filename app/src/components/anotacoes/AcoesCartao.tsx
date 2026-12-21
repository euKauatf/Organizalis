import type { ReactNode } from "react";

export interface Acao {
  rotulo: string;
  icone: ReactNode;
  aoClicar: () => void;
  perigo?: boolean;
}

export function AcoesCartao({ acoes, rodape = false }: { acoes: Acao[]; rodape?: boolean }) {
  return (
    <div
      className={`acoes-cartao z-10 flex gap-0.5 ${
        rodape
          ? "shrink-0 justify-start px-2 pb-2"
          : "absolute right-2 top-2 rounded-xl border border-line bg-surface/90 p-0.5 shadow-soft backdrop-blur"
      }`}
    >
      {acoes.map((acao) => (
        <button
          key={acao.rotulo}
          type="button"
          aria-label={acao.rotulo}
          title={acao.rotulo}
          onClick={acao.aoClicar}
          className={`grid h-8 w-8 place-items-center rounded-lg text-ink-2 transition-colors ${
            acao.perigo ? "hover:bg-bad-soft hover:text-bad" : "hover:bg-surface-2 hover:text-ink"
          }`}
        >
          {acao.icone}
        </button>
      ))}
    </div>
  );
}
