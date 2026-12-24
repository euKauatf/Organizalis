import type { ReactNode } from "react";
import { dataCurta, dinheiro, hojeISO } from "../../../lib/format";
import { hexDaCor, type LivreParaGastar, type ResumoFinancas, type SaldoConta } from "../../../lib/financas";

const MAX_CONTAS = 4;

function Linha({ rotulo, valor, cor, desconto }: { rotulo: string; valor: number; cor?: string; desconto?: boolean }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: cor ? hexDaCor(cor) : "transparent" }} />
      <span className="flex-1 min-w-0 truncate opacity-85">{rotulo}</span>
      <span className={`tabular font-semibold whitespace-nowrap ${!desconto && valor < 0 ? "text-leaf-bad" : ""}`}>
        {desconto ? "− " : ""}
        {dinheiro(valor)}
      </span>
    </li>
  );
}

function Moldura({
  rotulo,
  valor,
  apoio,
  rodape,
  children,
}: {
  rotulo: string;
  valor: number;
  apoio?: ReactNode;
  rodape?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={rotulo} className="@container min-w-0 rounded-2xl bg-leaf text-leaf-ink p-5 sm:p-6">
      <div className="grid h-full content-between gap-5 @xl:grid-cols-2 @xl:gap-x-10 @xl:gap-y-4">
        <div className={`min-w-0 ${rodape ? "@xl:row-span-2" : ""}`}>
          <h2 className="text-sm opacity-75">{rotulo}</h2>
          <p
            className={`font-display text-4xl leading-tight font-bold tracking-tight tabular mt-1 whitespace-nowrap ${
              dinheiro(valor).length <= 13 ? "xl:text-5xl xl:leading-tight" : ""
            } ${valor < 0 ? "text-leaf-bad" : ""}`}
          >
            {dinheiro(valor)}
          </p>
          {apoio}
        </div>
        <div className="min-w-0 pt-4 border-t border-white/15 @xl:pt-0 @xl:border-t-0 text-sm">{children}</div>
        {rodape && <div className="min-w-0 pt-4 border-t border-white/15 text-sm">{rodape}</div>}
      </div>
    </section>
  );
}

function Contas({ contas, rotulo }: { contas: SaldoConta[]; rotulo: string }) {
  if (contas.length > MAX_CONTAS) return <Linha rotulo={rotulo} valor={contas.reduce((s, c) => s + c.saldo, 0)} />;
  return contas.map((c) => <Linha key={c.id} rotulo={c.nome} valor={c.saldo} cor={c.cor} />);
}

function Livre({ livre, contas }: { livre: LivreParaGastar; contas: SaldoConta[] }) {
  const guardadas = contas.filter((c) => !c.dia_a_dia);
  const falta = livre.disponivel < -0.004;
  const semCompromissos = livre.previstos <= 0.004 && livre.faturas.length === 0;
  const comReceber = livre.disponivel + livre.a_receber;
  const comprometido = livre.previstos + livre.faturas.reduce((s, f) => s + f.valor, 0);
  const pctLivre = livre.disponivel > 0 && !semCompromissos ? (livre.disponivel / (livre.disponivel + comprometido)) * 100 : null;

  return (
    <Moldura
      rotulo="Livre para gastar"
      valor={livre.disponivel}
      apoio={
        <div className="mt-1 space-y-1 text-sm tabular">
          <p className="opacity-85">
            {falta ? (
              semCompromissos ? "As contas do dia a dia estão no vermelho." : "As saídas e faturas passam do que há nas contas do dia a dia."
            ) : livre.dias === 1 ? (
              "Para hoje, o último dia do mês."
            ) : (
              <>
                <span className="font-semibold">{dinheiro(livre.por_dia)} por dia</span> até {dataCurta(livre.ate)}
              </>
            )}
          </p>
          {livre.a_receber > 0.004 && (
            <p className="opacity-75">
              {dinheiro(comReceber)} quando entrarem os {dinheiro(livre.a_receber)} a receber
            </p>
          )}
          {livre.metas > 0.004 && <p className="opacity-75">Não desconta {dinheiro(livre.metas)} separados para metas</p>}
          {pctLivre !== null && (
            <div className="pt-3">
              <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
                <div className="h-full bg-leaf-ink" style={{ width: `${pctLivre}%` }} />
                <div className="h-full flex-1 bg-leaf-ink/30" />
              </div>
              <p className="mt-2 opacity-75">{dinheiro(comprometido)} já têm destino até o fim do mês</p>
            </div>
          )}
        </div>
      }
      rodape={
        guardadas.length > 0 && (
          <>
            <p className="mb-2 opacity-75">Guardado, fora dessa conta</p>
            <ul className="space-y-2.5">
              <Contas contas={guardadas} rotulo="Poupança e investimentos" />
            </ul>
          </>
        )
      }
    >
      <ul className="space-y-2.5">
        <Contas contas={contas.filter((c) => c.dia_a_dia)} rotulo="Contas do dia a dia" />
        {livre.previstos > 0.004 && <Linha rotulo="Saídas previstas" valor={livre.previstos} desconto />}
        {livre.faturas.map((f) => (
          <Linha key={f.cartao_id} rotulo={`Fatura ${f.nome}`} valor={f.valor} desconto />
        ))}
      </ul>
    </Moldura>
  );
}

export function CartaoLivre({ resumo, nomeMes, futuro }: { resumo: ResumoFinancas; nomeMes: string; futuro: boolean }) {
  if (resumo.livre) return <Livre livre={resumo.livre} contas={resumo.contas} />;

  const passado = !futuro && resumo.mes < hojeISO().slice(0, 7);
  const faturasSemConta = resumo.contas.reduce((s, c) => s + c.saldo_previsto, 0) - resumo.saldo_previsto;
  const mudaAteFim = Math.abs(resumo.saldo_previsto - resumo.saldo_total) >= 0.01;
  return (
    <Moldura
      rotulo={futuro ? `Saldo previsto no fim de ${nomeMes}` : passado ? `Saldo no fim de ${nomeMes}` : "Saldo nas contas"}
      valor={futuro ? resumo.saldo_previsto : resumo.saldo_total}
      apoio={
        !futuro && mudaAteFim ? (
          <p className="mt-1 text-sm opacity-75 tabular">
            Fim de {nomeMes}, com os previstos: <span className="font-semibold">{dinheiro(resumo.saldo_previsto)}</span>
          </p>
        ) : futuro ? (
          <p className="mt-1 text-sm opacity-75">Conta o que já está lançado, com as faturas que vencem até lá.</p>
        ) : undefined
      }
    >
      <ul className="space-y-2.5">
        {resumo.contas.map((c) => (
          <Linha key={c.id} rotulo={c.nome} valor={futuro ? c.saldo_previsto : c.saldo} cor={c.cor} />
        ))}
        {futuro && faturasSemConta > 0.004 && <Linha rotulo="Faturas sem conta definida" valor={faturasSemConta} desconto />}
      </ul>
    </Moldura>
  );
}
