import { Check, Pencil, Repeat, Trash2 } from "lucide-react";
import { dinheiro, lerData, MESES, relativo } from "../../lib/format";
import { agendado, detalheLancamento, ligadoAOutraArea, situacaoDe, type Cartao, type CategoriaFin, type Conta, type Lancamento } from "../../lib/financas";
import { SeloLancamento, ValorLancamento } from "./Pecas";

export function LinhaLancamento({
  l,
  contas,
  categorias,
  cartoes = [],
  aoEditar,
  aoApagar,
  aoPagar,
}: {
  l: Lancamento;
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes?: Cartao[];
  aoEditar?: (l: Lancamento) => void;
  aoApagar?: (l: Lancamento) => void;
  aoPagar?: (l: Lancamento) => void;
}) {
  const categoria = categorias.find((c) => c.id === l.categoria_id);
  return (
    <li className="group flex items-center gap-3 py-2.5">
      <SeloLancamento l={l} categoria={categoria} />
      {aoEditar ? (
        <button onClick={() => aoEditar(l)} className="flex-1 min-w-0 text-left rounded-md" aria-label={`${ligadoAOutraArea(l) ? "Ver" : "Editar"} ${l.descricao}`}>
          <InfoLancamento l={l} detalhe={detalheLancamento(l, contas, categorias, cartoes)} />
        </button>
      ) : (
        <div className="flex-1 min-w-0">
          <InfoLancamento l={l} detalhe={detalheLancamento(l, contas, categorias, cartoes)} />
        </div>
      )}
      {(!l.pago || agendado(l)) && !l.cartao_id && !ligadoAOutraArea(l) && aoPagar && (
        <button
          onClick={() => aoPagar(l)}
          aria-label={`${l.tipo === "entrada" ? "Recebi" : "Paguei"} ${l.descricao}`}
          className="shrink-0 inline-flex items-center gap-1 min-h-10 min-w-10 justify-center mouse:min-h-9 px-2.5 rounded-lg border border-line text-xs font-semibold text-ink-2 hover:text-ink hover:bg-surface-2"
        >
          <Check size={14} /> <span className="hidden sm:inline">{l.tipo === "entrada" ? "Recebi" : "Paguei"}</span>
        </button>
      )}
      <ValorLancamento l={l} />
      {aoApagar && (
        <span className="hidden md:flex shrink-0 pointer-fine:md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
          {aoEditar && !ligadoAOutraArea(l) && (
            <button
              onClick={() => aoEditar(l)}
              aria-hidden
              tabIndex={-1}
              className="grid place-items-center w-10 h-10 mouse:w-8 mouse:h-8 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            onClick={() => aoApagar(l)}
            aria-label={`Apagar ${l.descricao}`}
            className="grid place-items-center w-10 h-10 mouse:w-8 mouse:h-8 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft"
          >
            <Trash2 size={15} />
          </button>
        </span>
      )}
    </li>
  );
}

function InfoLancamento({ l, detalhe }: { l: Lancamento; detalhe: string }) {
  return (
    <>
      <span className="flex items-center gap-2 min-w-0">
        <span className="font-medium truncate">{l.descricao}</span>
        {l.recorrente_id && <Repeat size={13} role="img" aria-label="Repete todo mês" className="shrink-0 text-ink-3" />}
        {(!l.pago || agendado(l)) && (
          <span
            className={`shrink-0 text-micro font-semibold uppercase tracking-wide text-gold bg-gold-soft rounded px-1.5 py-0.5 ${
              l.cartao_id ? "" : "hidden sm:inline"
            }`}
          >
            {situacaoDe(l)}
          </span>
        )}
      </span>
      <span className="block text-xs text-ink-3 truncate">{detalhe}</span>
    </>
  );
}

function efeito(l: Lancamento): number {
  if (l.tipo === "entrada") return l.valor;
  if (l.tipo === "transferencia" || l.tipo === "pagamento_fatura") return 0;
  return -l.valor;
}

export function ListaPorDia({
  lancamentos,
  contas,
  categorias,
  cartoes = [],
  aoEditar,
  aoApagar,
  aoPagar,
}: {
  lancamentos: Lancamento[];
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes?: Cartao[];
  aoEditar: (l: Lancamento) => void;
  aoApagar: (l: Lancamento) => void;
  aoPagar: (l: Lancamento) => void;
}) {
  const grupos = new Map<string, Lancamento[]>();
  lancamentos.forEach((l) => {
    const k = l.data.slice(0, 10);
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  });

  return (
    <div className="space-y-5">
      {[...grupos.entries()].map(([dia, lista]) => {
        const d = lerData(dia);
        const saldo = lista.reduce((s, l) => s + efeito(l), 0);
        return (
          <section key={dia} aria-label={`${d.getDate()} de ${MESES[d.getMonth()]}`}>
            <div className="flex items-baseline justify-between gap-3 border-b border-line pb-1.5">
              <p className="text-xs font-semibold text-ink-2">
                {d.getDate()} de {MESES[d.getMonth()]}
                <span className="font-normal text-ink-3">, {relativo(dia)}</span>
              </p>
              {saldo !== 0 && (
                <p className={`text-xs tabular font-semibold ${saldo > 0 ? "text-good" : "text-ink-3"}`}>
                  {saldo > 0 ? "+ " : "− "}
                  {dinheiro(Math.abs(saldo))}
                </p>
              )}
            </div>
            <ul className="divide-y divide-line">
              {lista.map((l) => (
                <LinhaLancamento
                  key={l.id}
                  l={l}
                  contas={contas}
                  categorias={categorias}
                  cartoes={cartoes}
                  aoEditar={aoEditar}
                  aoApagar={aoApagar}
                  aoPagar={aoPagar}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
