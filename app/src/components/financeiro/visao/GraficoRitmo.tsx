import { useState } from "react";
import { dinheiro } from "../../../lib/format";
import type { RitmoMes } from "../../../lib/financas";

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

function topoRedondo(maximo: number): number {
  if (maximo <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(maximo));
  return [1, 2, 3, 4, 5, 6, 8, 10].map((n) => n * base).find((n) => n >= maximo) ?? maximo;
}

export function GraficoRitmo({ ritmo, nomeAtual, nomeAnterior, dias }: { ritmo: RitmoMes; nomeAtual: string; nomeAnterior: string; dias: number }) {
  const [dia, setDia] = useState<number | null>(null);
  const { atual, anterior } = ritmo;
  const total = Math.max(dias, anterior.length);
  const topo = topoRedondo(Math.max(atual.at(-1) ?? 0, anterior.at(-1) ?? 0));
  const temAnterior = (anterior.at(-1) ?? 0) > 0;
  const x = (i: number) => (i / (total - 1)) * 100;
  const y = (v: number) => 100 - (v / topo) * 100;
  const pontos = (serie: number[]) => serie.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const fim = atual.length - 1;
  const marcas = [1, 8, 15, 22, total];
  const foco = dia ?? Math.max(fim, 0);

  const doPonteiro = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (total - 1));
    setDia(Math.min(total - 1, Math.max(0, i)));
  };

  const teclas = (e: React.KeyboardEvent) => {
    const passo = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (passo) setDia(Math.min(total - 1, Math.max(0, foco + passo)));
    else if (e.key === "Home") setDia(0);
    else if (e.key === "End") setDia(total - 1);
    else return;
    e.preventDefault();
  };

  const linhasDoDia = (i: number) => [
    ...(i <= fim ? [{ nome: nomeAtual, valor: atual[i], cor: "var(--accent-text)" }] : []),
    ...(temAnterior && i < anterior.length ? [{ nome: nomeAnterior, valor: anterior[i], cor: "var(--ink-3)" }] : []),
  ];
  const doFoco = linhasDoDia(foco);

  return (
    <div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2 mb-3">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 h-[3px] rounded-full bg-accent-text" /> {nomeAtual}
        </li>
        {temAnterior && (
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden className="w-4 h-0.5 rounded-full bg-ink-3" /> {nomeAnterior}
          </li>
        )}
      </ul>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5">
        <div aria-hidden className="h-40 flex flex-col justify-between text-xs text-ink-3 tabular text-right leading-none -my-1.5">
          {[topo, topo / 2, 0].map((v) => (
            <span key={v}>{compacto.format(v)}</span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Gasto acumulado por dia do mês"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={foco + 1}
          aria-valuetext={`Dia ${foco + 1}: ${doFoco.map((l) => `${l.nome} ${dinheiro(l.valor)}`).join(", ") || "sem dados"}`}
          className="relative h-40 touch-pan-y"
          onPointerMove={doPonteiro}
          onPointerDown={doPonteiro}
          onPointerLeave={() => setDia(null)}
          onKeyDown={teclas}
          onBlur={() => setDia(null)}
        >
          {[0, 50, 100].map((t) => (
            <span key={t} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top: `${t}%` }} />
          ))}
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
            {temAnterior && (
              <polyline points={pontos(anterior)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeOpacity={0.7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            )}
            {atual.length > 1 && (
              <>
                <polygon points={`0,100 ${pontos(atual)} ${x(fim)},100`} fill="var(--accent-text)" fillOpacity={0.1} />
                <polyline points={pontos(atual)} fill="none" stroke="var(--accent-text)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          {dia !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-ink-3" style={{ left: `${x(dia)}%` }} />}
          {(dia === null ? linhasDoDia(fim).slice(0, 1) : linhasDoDia(dia)).map((l) => (
            <span
              key={l.nome}
              aria-hidden
              className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full ring-2 ring-surface"
              style={{ left: `${x(dia ?? fim)}%`, top: `${y(l.valor)}%`, background: l.cor }}
            />
          ))}
          {dia !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-full mb-1 z-10 w-max rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-soft"
              style={{ left: `${x(dia)}%`, transform: `translateX(-${x(dia)}%)` }}
            >
              <p className="font-semibold mb-1">Até o dia {dia + 1}</p>
              {linhasDoDia(dia).map((l) => (
                <p key={l.nome} className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: l.cor }} />
                  <span className="text-ink-2">{l.nome}</span>
                  <span className="ml-auto pl-3 tabular font-semibold">{dinheiro(l.valor)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <span />
        <div aria-hidden className="relative h-5 mt-2 text-xs text-ink-3 tabular">
          {marcas.map((d) => (
            <span key={d} className="absolute" style={{ left: `${x(d - 1)}%`, transform: `translateX(-${d === 1 ? 0 : d === total ? 100 : 50}%)` }}>
              {d === 1 ? "dia 1" : d}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
