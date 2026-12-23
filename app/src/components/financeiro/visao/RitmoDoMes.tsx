import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Painel } from "../../ui";
import { capitalizar, dinheiro, hojeISO, lerData, MESES } from "../../../lib/format";
import type { ResumoFinancas } from "../../../lib/financas";
import { Variacao } from "../Pecas";
import { GraficoRitmo } from "./GraficoRitmo";

function Numero({ rotulo, valor, negativo, children }: { rotulo: string; valor: number; negativo?: boolean; children?: ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-3 @lg:py-4 @xl:px-6 flex @lg:block items-baseline justify-between gap-3">
      <p className="text-sm text-ink-2">{rotulo}</p>
      <div className="text-right @lg:text-left min-w-0">
        <p className={`font-display text-xl font-bold tracking-tight tabular whitespace-nowrap ${negativo ? "text-bad" : ""}`}>
          {dinheiro(valor)}
        </p>
        <p className="text-xs text-ink-3 tabular">{children}</p>
      </div>
    </div>
  );
}

export function RitmoDoMes({ resumo, ano, mes }: { resumo: ResumoFinancas; ano: number; mes: number }) {
  const futuro = resumo.mes > hojeISO().slice(0, 7);
  const { comparacao: c, ritmo } = resumo;
  const nome = MESES[mes - 1];
  const nomeAnterior = MESES[(mes + 10) % 12];
  const temDados = ritmo.atual.length > 0 && Math.max(ritmo.atual.at(-1) ?? 0, ritmo.anterior.at(-1) ?? 0) > 0;
  const diferenca = c ? c.saiu - c.saiu_antes : 0;
  const saiDepois = c ? resumo.saiu - c.saiu : 0;
  const entraDepois = c ? resumo.entrou - c.entrou : 0;
  const quando = c?.parcial ? `até ${lerData(c.ate).getDate()} de ${nomeAnterior}` : `em ${nomeAnterior}`;

  return (
    <Painel className="@container min-w-0 flex flex-col">
      <div className="p-5 sm:p-6 flex-1">
        <h2 className="section-title">Ritmo de gastos</h2>
        <p className="text-sm text-ink-2 mt-0.5 mb-4 tabular">
          {!c ? (
            futuro ? (
              `${capitalizar(nome)} ainda não começou. O que já está lançado aparece abaixo.`
            ) : (
              `Não consegui comparar com ${nomeAnterior} agora.`
            )
          ) : c.saiu_antes <= 0.004 ? (
            `Sem gastos ${quando} para comparar.`
          ) : Math.abs(diferenca) < 0.5 ? (
            `Igual ao que você tinha gastado ${quando}.`
          ) : (
            <>
              <span className={`font-semibold ${diferenca > 0 ? "text-bad" : "text-good"}`}>
                {diferenca > 0 ? <ArrowUpRight aria-hidden size={15} className="inline -mt-0.5 mr-0.5" /> : <ArrowDownRight aria-hidden size={15} className="inline -mt-0.5 mr-0.5" />}
                {dinheiro(Math.abs(diferenca))} a {diferenca > 0 ? "mais" : "menos"}
              </span>{" "}
              do que você gastou {quando}
            </>
          )}
        </p>
        {temDados && (
          <GraficoRitmo ritmo={ritmo} nomeAtual={capitalizar(nome)} nomeAnterior={capitalizar(nomeAnterior)} dias={new Date(ano, mes, 0).getDate()} />
        )}
      </div>
      <div className="grid @lg:grid-cols-3 divide-y @lg:divide-y-0 @lg:divide-x divide-line border-t border-line py-1 @lg:py-0">
        <Numero rotulo="Entrou" valor={resumo.entrou}>
          {entraDepois > 0.004
            ? `${dinheiro(entraDepois)} com data depois de hoje`
            : c && c.entrou_antes > 0.004 && <Variacao atual={c.entrou} anterior={c.entrou_antes} />}
        </Numero>
        <Numero rotulo="Saiu" valor={resumo.saiu}>
          {saiDepois > 0.004
            ? `${dinheiro(saiDepois)} com data depois de hoje`
            : resumo.entrou > 0.004 && `${Math.round((resumo.saiu / resumo.entrou) * 100)}% do que entrou`}
        </Numero>
        <Numero rotulo={resumo.resultado < 0 ? "Faltou" : "Sobrou"} valor={Math.abs(resumo.resultado)} negativo={resumo.resultado < 0}>
          {resumo.a_receber > 0.004 && `${dinheiro(resumo.a_receber)} a receber em ${nome}`}
        </Numero>
      </div>
    </Painel>
  );
}
