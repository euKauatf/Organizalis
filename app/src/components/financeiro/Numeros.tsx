import type { ReactNode } from "react";
import { Painel } from "../ui";

export interface DadoNumero {
  rotulo: string;
  valor: string;
  classe?: string;
  detalhe?: ReactNode;
}

export function Numero({ rotulo, valor, classe = "", detalhe }: DadoNumero) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 bg-surface px-5 py-3 @lg:block @lg:py-4 @xl:px-6">
      <dt className="text-sm text-ink-2">{rotulo}</dt>
      <dd className="min-w-0 text-right @lg:text-left">
        <span className={`block font-display text-xl font-bold tracking-tight tabular whitespace-nowrap @3xl:text-2xl ${classe}`}>{valor}</span>
        {detalhe && <span className="block text-xs text-ink-3 tabular">{detalhe}</span>}
      </dd>
    </div>
  );
}

const COLUNAS: Record<number, string> = {
  2: "@lg:grid-cols-2",
  3: "@lg:grid-cols-3",
  4: "@lg:grid-cols-2 @3xl:grid-cols-4",
};

export function FaixaNumeros({ numeros, acao, children }: { numeros: DadoNumero[]; acao?: ReactNode; children?: ReactNode }) {
  return (
    <Painel className="@container min-w-0 overflow-hidden">
      <div className="flex flex-col @3xl:flex-row @3xl:items-center">
        <dl className={`grid min-w-0 flex-1 gap-px bg-line ${COLUNAS[numeros.length] ?? ""}`}>
          {numeros.map((n) => (
            <Numero key={n.rotulo} {...n} />
          ))}
        </dl>
        {acao && <div className="border-t border-line px-5 py-3 max-sm:*:w-full @xl:px-6 @3xl:border-t-0 @3xl:border-l @3xl:py-5">{acao}</div>}
      </div>
      {children && <div className="border-t border-line px-5 py-4 @xl:px-6">{children}</div>}
    </Painel>
  );
}
