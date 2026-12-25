import { createElement } from "react";
import { ArrowLeftRight, CreditCard } from "lucide-react";
import { dinheiro } from "../../lib/format";
import type { CorCategoria } from "../../lib/types";
import { CORES, ICONES, hexDaCor, iconeDe, variacao, type CategoriaFin, type Lancamento } from "../../lib/financas";

export function SeloCategoria({
  cor,
  icone,
  tamanho = 36,
}: {
  cor: string | null | undefined;
  icone: string | null | undefined;
  tamanho?: number;
}) {
  const hex = hexDaCor(cor);
  return (
    <span
      aria-hidden
      className="shrink-0 grid place-items-center rounded-full"
      style={{ width: tamanho, height: tamanho, background: `${hex}1f`, color: hex }}
    >
      {createElement(iconeDe(icone), { size: Math.round(tamanho * 0.47), strokeWidth: 2.2 })}
    </span>
  );
}

export function SeloLancamento({ l, categoria }: { l: Lancamento; categoria?: CategoriaFin }) {
  if (l.tipo === "transferencia" || l.tipo === "pagamento_fatura") {
    return (
      <span aria-hidden className="shrink-0 grid place-items-center w-9 h-9 rounded-full bg-surface-2 text-ink-2">
        {l.tipo === "transferencia" ? <ArrowLeftRight size={16} /> : <CreditCard size={16} />}
      </span>
    );
  }
  return <SeloCategoria cor={categoria?.cor} icone={categoria?.icone} />;
}

export function Variacao({ atual, anterior, gasto }: { atual: number; anterior: number; gasto?: boolean }) {
  const pct = variacao(atual, anterior);
  if (pct === null) return <span className="text-ink-3">Sem dados do mês anterior</span>;
  const subiu = pct >= 0;
  const bom = gasto ? !subiu : subiu;
  return (
    <span className="text-ink-3">
      <span className={bom ? "text-good font-semibold" : "text-bad font-semibold"}>
        {subiu ? "+" : "−"}
        {Math.abs(pct).toFixed(0)}%
      </span>{" "}
      vs. {dinheiro(anterior)}
    </span>
  );
}

export function ValorLancamento({ l, className = "" }: { l: Lancamento; className?: string }) {
  const neutro = l.tipo === "transferencia" || l.tipo === "pagamento_fatura";
  const cor = l.tipo === "entrada" ? "text-good" : neutro || !l.pago ? "text-ink-2" : "text-ink";
  const sinal = l.tipo === "entrada" ? "+ " : neutro ? "" : "− ";
  return (
    <span className={`tabular whitespace-nowrap ${cor} ${l.pago ? "font-semibold" : "font-medium"} ${className}`}>
      {sinal}
      {dinheiro(l.valor)}
    </span>
  );
}

export function SeletorCor({ valor, aoMudar }: { valor: CorCategoria; aoMudar: (c: CorCategoria) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor">
      {(Object.keys(CORES) as CorCategoria[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={valor === c}
          aria-label={CORES[c].rotulo}
          onClick={() => aoMudar(c)}
          className={`w-8 h-8 rounded-full transition-shadow ${valor === c ? "ring-2 ring-offset-2 ring-ink ring-offset-surface" : ""}`}
          style={{ background: CORES[c].hex }}
        />
      ))}
    </div>
  );
}

export function SeletorIcone({ valor, aoMudar }: { valor: string; aoMudar: (icone: string) => void }) {
  return (
    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
      {Object.entries(ICONES).map(([nome, { rotulo, Icone }]) => (
        <button
          key={nome}
          type="button"
          aria-pressed={valor === nome}
          aria-label={rotulo}
          title={rotulo}
          onClick={() => aoMudar(nome)}
          className={`grid place-items-center h-10 rounded-lg border transition-colors ${
            valor === nome ? "border-ink bg-surface-2 text-ink" : "border-line text-ink-3 hover:text-ink"
          }`}
        >
          <Icone size={18} />
        </button>
      ))}
    </div>
  );
}

export function SeloCartao({ cor, tamanho = 36 }: { cor: string | null | undefined; tamanho?: number }) {
  const hex = hexDaCor(cor);
  return (
    <span
      aria-hidden
      className="shrink-0 grid place-items-center rounded-xl"
      style={{ width: tamanho, height: tamanho, background: `${hex}1f`, color: hex }}
    >
      <CreditCard size={Math.round(tamanho * 0.47)} strokeWidth={2.2} />
    </span>
  );
}
