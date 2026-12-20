import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Painel, Esqueleto, AvisoErro } from "../../ui";
import { api } from "../../../lib/api";
import { useCarregar } from "../../../lib/hooks";
import { dinheiro } from "../../../lib/format";
import { rotuloMes, type CategoriaFin, type Relatorio } from "../../../lib/financas";

const PERIODOS = [6, 12, 24];
const CORES_VARS =
  "[--serie-1:#257de0] [--serie-2:#f47230] [--serie-3:#00b894] [--serie-4:#f2a600] [--serie-5:#ee7fac] " +
  "dark:[--serie-1:#338ced] dark:[--serie-2:#e76624] dark:[--serie-3:#00a888] dark:[--serie-4:#d28e05] dark:[--serie-5:#e24d8b]";
const SERIES = ["var(--serie-1)", "var(--serie-2)", "var(--serie-3)", "var(--serie-4)", "var(--serie-5)"];
const OUTRAS = "var(--ink-3)";

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const eixo = (v: number) => compacto.format(v);

function rotuloEixo(mes: string, i: number) {
  const [a, m] = mes.split("-");
  return m === "01" || i === 0 ? `${rotuloMes(mes, false)} ${a.slice(2)}` : rotuloMes(mes, false);
}

interface ItemDica {
  nome: string;
  valor: number;
  cor: string;
  tracejado?: boolean;
}

function Dica({ titulo, itens, rodape }: { titulo: string; itens: ItemDica[]; rodape?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-lg text-sm min-w-[180px]">
      <p className="font-semibold mb-1.5">{titulo}</p>
      <ul className="space-y-1">
        {itens.map((i) => (
          <li key={i.nome} className="flex items-center gap-2">
            <span
              aria-hidden
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ background: i.cor, opacity: i.tracejado ? 0.45 : 1 }}
            />
            <span className="flex-1 text-ink-2">{i.nome}</span>
            <span className="tabular font-semibold">{dinheiro(i.valor)}</span>
          </li>
        ))}
      </ul>
      {rodape && <p className="mt-1.5 text-xs text-ink-3">{rodape}</p>}
    </div>
  );
}

function Legenda({ itens }: { itens: { nome: string; cor: string; claro?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
      {itens.map((i) => (
        <li key={i.nome} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-sm" style={{ background: i.cor, opacity: i.claro ? 0.45 : 1 }} />
          {i.nome}
        </li>
      ))}
    </ul>
  );
}

export function AbaRelatorios({ mes, versao, categorias }: { mes: string; versao: number; categorias: CategoriaFin[] }) {
  const [quantos, setQuantos] = useState(12);
  const dados = useCarregar(
    () => api<Relatorio>(`/api/financas/relatorio?ate=${mes}&meses=${quantos}`),
    [mes, quantos, versao],
    null as Relatorio | null,
  );

  const seletor = (
    <div className="flex items-center gap-1 p-1 bg-surface-2 rounded-xl w-fit" role="radiogroup" aria-label="Período">
      {PERIODOS.map((p) => (
        <button
          key={p}
          role="radio"
          aria-checked={quantos === p}
          onClick={() => setQuantos(p)}
          className={`min-h-9 px-3 rounded-lg text-sm font-semibold transition-colors ${
            quantos === p ? "bg-surface shadow-sm text-ink" : "text-ink-2 hover:text-ink"
          }`}
        >
          {p} meses
        </button>
      ))}
    </div>
  );

  if (dados.erro) return <AvisoErro texto={dados.erro} aoTentar={dados.recarregar} />;
  if (!dados.dados)
    return (
      <div className="space-y-6">
        {seletor}
        <Esqueleto className="h-80 rounded-2xl" />
      </div>
    );

  const { meses, categorias: porCategoria } = dados.dados;
  const inicio = meses.findIndex((m) => m.entrou + m.saiu + m.a_receber + m.a_pagar > 0);
  const usados = inicio < 0 ? [] : meses.slice(inicio);
  const fechados = usados.filter((m) => !m.previsto);
  const media = (f: (m: (typeof meses)[number]) => number) =>
    fechados.length ? fechados.reduce((s, m) => s + f(m), 0) / fechados.length : 0;
  const mediaEntrou = media((m) => m.entrou);
  const mediaSaiu = media((m) => m.saiu);
  const melhor = fechados.reduce<(typeof meses)[number] | null>(
    (b, m) => (!b || m.entrou - m.saiu > b.entrou - b.saiu ? m : b),
    null,
  );

  const fluxo = meses.map((m, i) => ({
    rotulo: rotuloEixo(m.mes, i),
    mes: m.mes,
    entrou: m.entrou,
    aReceber: m.a_receber,
    saiu: m.saiu,
    aPagar: m.a_pagar,
  }));

  const ultimoFechado = fechados.length ? meses.indexOf(fechados[fechados.length - 1]) : -1;
  const saldo = meses.map((m, i) => ({
    rotulo: rotuloEixo(m.mes, i),
    mes: m.mes,
    realizado: m.previsto ? null : m.saldo,
    previsto: m.previsto || i === ultimoFechado ? m.saldo : null,
    valor: m.saldo,
    ehPrevisto: m.previsto,
  }));

  const nomeCategoria = (id: number | null) =>
    id === null ? "Sem categoria" : (categorias.find((c) => c.id === id)?.nome ?? "Categoria apagada");
  const totais = new Map<number | null, number>();
  porCategoria.forEach((c) => totais.set(c.categoria_id, (totais.get(c.categoria_id) ?? 0) + c.total));
  const ranking = [...totais.entries()].sort((a, b) => b[1] - a[1]);
  const principais = ranking.slice(0, 5).map(([id]) => id);
  const temOutras = ranking.length > 5;
  const chaveCat = (id: number | null) => `c${id ?? "sem"}`;
  const pilha = meses.map((m, i) => {
    const linha: Record<string, string | number> = { rotulo: rotuloEixo(m.mes, i), mes: m.mes };
    principais.forEach((id) => (linha[chaveCat(id)] = 0));
    if (temOutras) linha.outras = 0;
    porCategoria
      .filter((c) => c.mes === m.mes)
      .forEach((c) => {
        const k = principais.includes(c.categoria_id) ? chaveCat(c.categoria_id) : "outras";
        linha[k] = Number(linha[k] ?? 0) + c.total;
      });
    return linha;
  });
  const seriesCat = [
    ...principais.map((id, i) => ({ chave: chaveCat(id), nome: nomeCategoria(id), cor: SERIES[i] })),
    ...(temOutras ? [{ chave: "outras", nome: "Outras", cor: OUTRAS }] : []),
  ];

  const anteriores = usados.filter((m) => m.mes < mes);
  const comparacao = ranking
    .map(([id]) => {
      const este = porCategoria.find((c) => c.mes === mes && c.categoria_id === id)?.total ?? 0;
      const somaAntes = porCategoria
        .filter((c) => c.categoria_id === id && anteriores.some((m) => m.mes === c.mes))
        .reduce((s, c) => s + c.total, 0);
      const mediaAntes = anteriores.length ? somaAntes / anteriores.length : 0;
      return { id, nome: nomeCategoria(id), este, mediaAntes, diff: este - mediaAntes };
    })
    .filter((c) => c.este > 0 || c.mediaAntes > 0);
  const mesAtual = meses[meses.length - 1];

  const grade = <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />;
  const eixoX = <XAxis dataKey="rotulo" tickLine={false} axisLine={{ stroke: "var(--line)" }} tick={{ fill: "var(--ink-3)", fontSize: 12 }} interval="preserveStartEnd" minTickGap={8} />;
  const eixoY = <YAxis tickFormatter={eixo} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 12 }} width={52} />;

  return (
    <div className={`space-y-6 ${CORES_VARS}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {seletor}
        <p className="text-sm text-ink-3">
          Até {rotuloMes(mes)}. As médias usam os meses já terminados, a partir do primeiro lançamento.
        </p>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[
          { rotulo: "Entra por mês", valor: dinheiro(mediaEntrou) },
          { rotulo: "Sai por mês", valor: dinheiro(mediaSaiu) },
          {
            rotulo: mediaEntrou - mediaSaiu >= 0 ? "Sobra por mês" : "Falta por mês",
            valor: dinheiro(Math.abs(mediaEntrou - mediaSaiu)),
            classe: mediaEntrou - mediaSaiu >= 0 ? "text-good" : "text-bad",
          },
          {
            rotulo: "Melhor mês",
            valor: melhor ? rotuloMes(melhor.mes) : "—",
            detalhe: melhor ? `sobrou ${dinheiro(melhor.entrou - melhor.saiu)}` : undefined,
          },
        ].map((t) => (
          <Painel key={t.rotulo} className="p-4 sm:p-5">
            <p className="text-sm text-ink-3">{t.rotulo}</p>
            <p className={`mt-1 text-xl sm:text-2xl font-bold tracking-tight tabular whitespace-nowrap ${t.classe ?? ""}`}>{t.valor}</p>
            {t.detalhe && <p className="text-xs text-ink-3 mt-0.5 tabular">{t.detalhe}</p>}
          </Painel>
        ))}
      </div>
      {fechados.length === 0 && (
        <p className="text-sm text-ink-3 -mt-3">Ainda não há meses fechados nesse período para calcular médias.</p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Painel className="p-4 sm:p-6 min-w-0">
          <h2 className="section-title">Entrou e saiu</h2>
          <p className="text-sm text-ink-3 mt-0.5 mb-3">Transferências e pagamentos de fatura não entram. Compras no cartão contam no mês da compra.</p>
          <Legenda
            itens={[
              { nome: "Entrou", cor: "var(--serie-1)" },
              { nome: "A receber", cor: "var(--serie-1)", claro: true },
              { nome: "Saiu", cor: "var(--serie-2)" },
              { nome: "A pagar", cor: "var(--serie-2)", claro: true },
            ]}
          />
          <div className="h-64 mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fluxo} barGap={2} barCategoryGap="22%">
                {grade}
                {eixoX}
                {eixoY}
                <Tooltip
                  cursor={{ fill: "var(--surface-2)", opacity: 0.6 }}
                  content={({ active, payload }) => {
                    const d = active && payload?.[0]?.payload;
                    if (!d) return null;
                    const itens: ItemDica[] = [
                      { nome: "Entrou", valor: d.entrou, cor: "var(--serie-1)" },
                      ...(d.aReceber > 0 ? [{ nome: "A receber", valor: d.aReceber, cor: "var(--serie-1)", tracejado: true }] : []),
                      { nome: "Saiu", valor: d.saiu, cor: "var(--serie-2)" },
                      ...(d.aPagar > 0 ? [{ nome: "A pagar", valor: d.aPagar, cor: "var(--serie-2)", tracejado: true }] : []),
                    ];
                    const sobra = d.entrou + d.aReceber - d.saiu - d.aPagar;
                    return <Dica titulo={rotuloMes(d.mes)} itens={itens} rodape={`${sobra >= 0 ? "Sobra" : "Falta"} ${dinheiro(Math.abs(sobra))}`} />;
                  }}
                />
                <Bar dataKey="entrou" stackId="e" fill="var(--serie-1)" stroke="var(--surface)" strokeWidth={1} maxBarSize={20} />
                <Bar dataKey="aReceber" stackId="e" fill="var(--serie-1)" fillOpacity={0.45} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={20} />
                <Bar dataKey="saiu" stackId="s" fill="var(--serie-2)" stroke="var(--surface)" strokeWidth={1} maxBarSize={20} />
                <Bar dataKey="aPagar" stackId="s" fill="var(--serie-2)" fillOpacity={0.45} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Painel>

        <Painel className="p-4 sm:p-6 min-w-0">
          <h2 className="section-title">Saldo nas contas</h2>
          <p className="text-sm text-ink-3 mt-0.5 mb-3">
            No fim de cada mês. O trecho claro é previsto: conta o que ainda vai pagar e receber, e as faturas em aberto.
          </p>
          <div className="h-64 mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={saldo}>
                {grade}
                {eixoX}
                {eixoY}
                <Tooltip
                  cursor={{ stroke: "var(--ink-3)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const d = active && payload?.[0]?.payload;
                    if (!d) return null;
                    return (
                      <Dica
                        titulo={rotuloMes(d.mes)}
                        itens={[{ nome: d.ehPrevisto ? "Saldo previsto" : "Saldo", valor: d.valor, cor: "var(--serie-1)", tracejado: d.ehPrevisto }]}
                      />
                    );
                  }}
                />
                <Area type="linear" dataKey="realizado" stroke="none" fill="var(--serie-1)" fillOpacity={0.1} connectNulls={false} isAnimationActive={false} />
                <Line
                  type="linear"
                  dataKey="realizado"
                  stroke="var(--serie-1)"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2, fill: "var(--serie-1)" }}
                  connectNulls={false}
                />
                <Line
                  type="linear"
                  dataKey="previsto"
                  stroke="var(--serie-1)"
                  strokeOpacity={0.45}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2, fill: "var(--serie-1)" }}
                  connectNulls={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {mesAtual && (
            <p className="mt-2 text-sm text-ink-2 tabular">
              {mesAtual.previsto ? "Previsto para o fim de " : "Fim de "}
              {rotuloMes(mesAtual.mes)}: <span className="font-semibold text-ink">{dinheiro(mesAtual.saldo)}</span>
            </p>
          )}
        </Painel>
      </div>

      <Painel className="p-4 sm:p-6 min-w-0">
        <h2 className="section-title">Gastos por categoria</h2>
        <p className="text-sm text-ink-3 mt-0.5 mb-3">As cinco categorias com mais gastos no período. As demais estão em "Outras".</p>
        {seriesCat.length === 0 ? (
          <p className="text-sm text-ink-3 py-8 text-center">Sem gastos no período.</p>
        ) : (
          <>
            <Legenda itens={seriesCat.map((s) => ({ nome: s.nome, cor: s.cor }))} />
            <div className="h-72 mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pilha} barCategoryGap="28%">
                  {grade}
                  {eixoX}
                  {eixoY}
                  <Tooltip
                    cursor={{ fill: "var(--surface-2)", opacity: 0.6 }}
                    content={({ active, payload }) => {
                      const d = active && payload?.[0]?.payload;
                      if (!d) return null;
                      const itens = seriesCat
                        .map((s) => ({ nome: s.nome, valor: Number(d[s.chave] ?? 0), cor: s.cor }))
                        .filter((i) => i.valor > 0)
                        .reverse();
                      const total = itens.reduce((s, i) => s + i.valor, 0);
                      return <Dica titulo={rotuloMes(String(d.mes))} itens={itens} rodape={`Total ${dinheiro(total)}`} />;
                    }}
                  />
                  {seriesCat.map((s, i) => (
                    <Bar
                      key={s.chave}
                      dataKey={s.chave}
                      stackId="cat"
                      fill={s.cor}
                      stroke="var(--surface)"
                      strokeWidth={1}
                      maxBarSize={24}
                      radius={i === seriesCat.length - 1 ? [4, 4, 0, 0] : undefined}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Painel>

      {comparacao.length > 0 && (
        <Painel className="p-4 sm:p-6 min-w-0">
          <h2 className="section-title">{rotuloMes(mes)} comparado com a média</h2>
          <p className="text-sm text-ink-3 mt-0.5 mb-3">
            {anteriores.length === 0
              ? "Ainda não há meses anteriores com lançamentos para comparar."
              : `Média ${anteriores.length === 1 ? "do mês anterior" : `dos ${anteriores.length} meses anteriores`} com lançamentos.`}
            {mesAtual?.previsto ? " O mês atual ainda não terminou." : ""}
          </p>
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full min-w-[520px] text-sm border-separate border-spacing-0">
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th className="pb-2 pl-4 sm:pl-0 font-semibold border-b border-line">Categoria</th>
                  <th className="pb-2 px-2 font-semibold border-b border-line text-right">{rotuloMes(mes)}</th>
                  <th className="pb-2 px-2 font-semibold border-b border-line text-right">Média</th>
                  <th className="pb-2 pr-4 sm:pr-0 font-semibold border-b border-line text-right">Diferença</th>
                </tr>
              </thead>
              <tbody>
                {comparacao.map((c) => {
                  const igual = Math.abs(c.diff) < 0.5;
                  const pct = c.mediaAntes > 0 ? Math.round((c.diff / c.mediaAntes) * 100) : null;
                  return (
                    <tr key={c.id ?? "sem"}>
                      <td className="py-2 pl-4 sm:pl-0 border-b border-line font-medium">{c.nome}</td>
                      <td className="py-2 px-2 border-b border-line text-right tabular">{dinheiro(c.este)}</td>
                      <td className="py-2 px-2 border-b border-line text-right tabular text-ink-2">{dinheiro(c.mediaAntes)}</td>
                      <td
                        className={`py-2 pr-4 sm:pr-0 border-b border-line text-right tabular font-semibold whitespace-nowrap ${
                          igual ? "text-ink-3" : c.diff > 0 ? "text-bad" : "text-good"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 justify-end">
                          {igual ? <Minus size={14} /> : c.diff > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                          {igual ? "igual" : `${c.diff > 0 ? "+" : "−"} ${dinheiro(Math.abs(c.diff))}`}
                          {!igual && pct !== null && <span className="text-xs font-normal text-ink-3">({pct > 0 ? "+" : ""}{pct}%)</span>}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Painel>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer text-ink-2 hover:text-ink w-fit">Ver os números mês a mês</summary>
        <div className="overflow-x-auto mt-3">
          <table className="w-full min-w-[560px] text-sm border-separate border-spacing-0">
            <thead>
              <tr className="text-left text-xs text-ink-3">
                {["Mês", "Entrou", "A receber", "Saiu", "A pagar", "Saldo no fim"].map((t, i) => (
                  <th key={t} className={`pb-2 px-2 font-semibold border-b border-line ${i ? "text-right" : ""}`}>
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {meses.map((m) => (
                <tr key={m.mes}>
                  <td className="py-1.5 px-2 border-b border-line">
                    {rotuloMes(m.mes)}
                    {m.previsto && <span className="ml-1.5 text-xs text-ink-3">previsto</span>}
                  </td>
                  {[m.entrou, m.a_receber, m.saiu, m.a_pagar, m.saldo].map((v, i) => (
                    <td key={i} className="py-1.5 px-2 border-b border-line text-right tabular">
                      {dinheiro(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
