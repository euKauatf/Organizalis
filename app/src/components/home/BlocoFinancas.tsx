import { Link } from "react-router-dom";
import { Receipt } from "lucide-react";
import { Esqueleto, Progresso } from "../ui";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import { capitalizar, dinheiro, inicioDoDia, lerData, mesReferencia, MESES, relativo } from "../../lib/format";
import type { ResumoFinancas } from "../../lib/financas";

const MAX_CONTAS = 5;

interface AConta {
  chave: string;
  nome: string;
  data: string;
  valor: number;
  atrasada: boolean;
}

export function BlocoFinancas() {
  const agora = new Date();
  const hoje = inicioDoDia(agora);
  const mes = agora.getMonth() + 1;
  const ref = mesReferencia(agora.getFullYear(), mes);
  const resumo = useCarregar<ResumoFinancas | null>(
    () => api<ResumoFinancas>(`/api/financas/resumo?mes=${ref}`),
    [ref],
    null,
    { aoVoltar: true },
  );
  const r = resumo.dados;

  const cabecalho = (
    <div className="flex items-center justify-between">
      <h2 className="section-title">{capitalizar(MESES[mes - 1])}</h2>
      <Link to="/financeiro" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline md:min-h-0">
        Finanças
      </Link>
    </div>
  );

  if (resumo.erro) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {cabecalho}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-3">Não consegui carregar as finanças agora.</p>
          <button type="button" onClick={resumo.recarregar} className="text-sm font-semibold text-accent-text underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  if (resumo.carregando || !r) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {cabecalho}
        <div className="space-y-3 pt-4">
          <Esqueleto className="h-4 w-1/3" />
          <Esqueleto className="h-9 w-2/3" />
          <Esqueleto className="h-2 w-full" />
        </div>
      </div>
    );
  }

  if (r.contas.length === 0 && r.entrou === 0 && r.saiu === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {cabecalho}
        <p className="mt-3 text-sm text-ink-3">Cadastre uma conta em Finanças para ver o saldo aqui.</p>
      </div>
    );
  }

  const aPagar: AConta[] = [
    ...r.cartoes
      .filter((c) => c.fatura.restante > 0.004 || c.atrasado > 0.004)
      .map((c) => ({
        chave: `fatura-${c.id}`,
        nome: `Fatura ${c.nome}`,
        data: c.fatura.vencimento,
        valor: Math.max(0, c.fatura.restante) + c.atrasado,
        atrasada: c.fatura.status === "vencida" || c.atrasado > 0.004,
      })),
    ...r.pendentes
      .filter((l) => l.tipo === "saida")
      .map((l) => ({
        chave: `lancamento-${l.id}`,
        nome: l.descricao,
        data: l.data,
        valor: l.valor,
        atrasada: lerData(l.data) < hoje,
      })),
  ].sort((a, b) => a.data.localeCompare(b.data));
  const sobra = aPagar.length - MAX_CONTAS;
  const mudaAteFim = Math.abs(r.saldo_previsto - r.saldo_total) >= 0.01;

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      {cabecalho}
      <p className="mt-3 text-sm text-ink-2">Saldo nas contas</p>
      <p className={`font-display whitespace-nowrap text-2xl @[17rem]:text-3xl font-bold leading-tight tabular tracking-tight ${r.saldo_total < 0 ? "text-bad" : "text-ink"}`}>
        {dinheiro(r.saldo_total)}
      </p>
      {mudaAteFim && (
        <p className="text-sm tabular text-ink-3">
          No fim do mês: <span className="font-semibold text-ink-2">{dinheiro(r.saldo_previsto)}</span>
        </p>
      )}

      {(r.entrou > 0 || r.saiu > 0) && (
        <div className="mt-3">
          <Progresso valor={r.entrou > 0 ? (r.saiu / r.entrou) * 100 : 100} cor={r.saiu > r.entrou ? "bg-bad" : "bg-gold"} />
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs tabular text-ink-3">
            <span>Saiu {dinheiro(r.saiu)}</span>
            <span>Entrou {dinheiro(r.entrou)}</span>
          </div>
        </div>
      )}

      {aPagar.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-2">
            <Receipt size={15} /> Para pagar
          </p>
          <ul className="space-y-1.5">
            {aPagar.slice(0, MAX_CONTAS).map((c) => (
              <li key={c.chave} className="flex justify-between gap-3 text-sm">
                <span className="truncate">
                  {c.nome}{" "}
                  <span className={c.atrasada ? "text-bad" : "text-ink-3"}>
                    {c.atrasada ? "venceu" : "vence"} {relativo(c.data)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular">{dinheiro(c.valor)}</span>
              </li>
            ))}
          </ul>
          {sobra > 0 && (
            <Link to="/financeiro" className="mt-2 inline-block text-sm font-semibold text-accent-text underline-offset-2 hover:underline">
              Mais {sobra} em Finanças
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
