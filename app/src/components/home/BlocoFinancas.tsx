import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Receipt } from "lucide-react";
import { Esqueleto, Progresso } from "../ui";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import { capitalizar, dataCurta, dinheiro, inicioDoDia, lerData, mesReferencia, MESES, relativo } from "../../lib/format";
import { ligadoAOutraArea, type ComparacaoMes, type Lancamento, type LivreParaGastar, type ResumoFinancas } from "../../lib/financas";
import { FalhaAoCarregar } from "./FalhaAoCarregar";
import { EVENTO_FINANCAS, PagarConta } from "./PagarConta";

const MAX_CONTAS = 5;
const ACAO =
  "inline-flex items-center justify-end font-semibold text-accent-text underline-offset-2 hover:underline toque:-my-2.5 toque:min-h-10 toque:min-w-12 @sm:min-w-14 toque:@sm:my-0";

interface AConta {
  chave: string;
  nome: string;
  data: string;
  valor: number;
  atrasada: boolean;
  lancamento?: Lancamento;
}

function Valor({ valor }: { valor: number }) {
  return (
    <p className={`font-display whitespace-nowrap text-2xl @[17rem]:text-3xl font-bold leading-tight tabular tracking-tight ${valor < 0 ? "text-bad" : "text-ink"}`}>
      {dinheiro(valor)}
    </p>
  );
}

function Parcela({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="min-w-0">{rotulo}</dt>
      <dd className="shrink-0 font-semibold tabular text-ink">{valor}</dd>
    </div>
  );
}

function Livre({ livre, guardado }: { livre: LivreParaGastar; guardado: number }) {
  const comprometido = livre.em_contas - livre.disponivel;
  const temDestino = comprometido > 0.004;
  const temGuardado = Math.abs(guardado) > 0.004;
  const falta = livre.disponivel < -0.004;

  return (
    <div>
      <p className="text-sm text-ink-2">Livre para gastar</p>
      <Valor valor={livre.disponivel} />
      <div className="space-y-0.5 text-sm tabular text-ink-3">
        <p>
          {falta ? (
            temDestino ? "O que falta pagar passa do que há nas contas." : "As contas do dia a dia estão no vermelho."
          ) : livre.dias === 1 ? (
            "Para hoje, o último dia do mês."
          ) : (
            <>
              <span className="font-semibold text-ink-2">{dinheiro(livre.por_dia)} por dia</span> até {dataCurta(livre.ate)}
            </>
          )}
        </p>
        {livre.a_receber > 0.004 && (
          <p>
            {dinheiro(livre.disponivel + livre.a_receber)} quando entrarem os {dinheiro(livre.a_receber)} a receber
          </p>
        )}
        {livre.metas > 0.004 && <p>Não desconta {dinheiro(livre.metas)} separados para metas</p>}
      </div>
      {(temDestino || temGuardado) && (
        <dl className="mt-3 space-y-1 text-sm text-ink-2">
          {temDestino && (
            <>
              <Parcela rotulo={temGuardado ? "Contas do dia a dia" : "Saldo nas contas"} valor={dinheiro(livre.em_contas)} />
              <Parcela rotulo="Já tem destino" valor={`− ${dinheiro(comprometido)}`} />
            </>
          )}
          {temGuardado && <Parcela rotulo="Guardado à parte" valor={dinheiro(guardado)} />}
        </dl>
      )}
    </div>
  );
}

function Ritmo({ comparacao: c, mesAnterior }: { comparacao: ComparacaoMes; mesAnterior: string }) {
  const diferenca = c.saiu - c.saiu_antes;
  const quando = c.parcial ? `até ${lerData(c.ate).getDate()} de ${mesAnterior}` : `em ${mesAnterior}`;
  if (c.saiu_antes <= 0.004) return null;
  if (Math.abs(diferenca) < 0.5) return <p>Igual ao que você tinha gastado {quando}.</p>;
  const subiu = diferenca > 0;
  const Seta = subiu ? ArrowUpRight : ArrowDownRight;
  return (
    <p>
      <span className={`font-semibold ${subiu ? "text-bad" : "text-good"}`}>
        <Seta aria-hidden size={15} className="-mt-0.5 mr-0.5 inline" />
        {dinheiro(Math.abs(diferenca))} a {subiu ? "mais" : "menos"}
      </span>{" "}
      do que você gastou {quando}
    </p>
  );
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
  const [pagando, setPagando] = useState<Lancamento | null>(null);
  const { recarregar } = resumo;
  const r = resumo.dados;

  useEffect(() => {
    window.addEventListener(EVENTO_FINANCAS, recarregar);
    return () => window.removeEventListener(EVENTO_FINANCAS, recarregar);
  }, [recarregar]);

  const cabecalho = (
    <div className="flex items-center justify-between">
      <h2 className="section-title">{capitalizar(MESES[mes - 1])}</h2>
      <Link to="/financeiro" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-0">
        Finanças
      </Link>
    </div>
  );

  if (!resumo.pronto && resumo.erro) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {cabecalho}
        <div className="mt-3">
          <FalhaAoCarregar texto="Não consegui carregar as finanças agora." aoTentar={recarregar} />
        </div>
      </div>
    );
  }

  if (!resumo.pronto || !r) {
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
        lancamento: ligadoAOutraArea(l) || l.conta_id === null ? undefined : l,
      })),
  ].sort((a, b) => a.data.localeCompare(b.data));
  const sobra = aPagar.length - MAX_CONTAS;
  const mudaAteFim = Math.abs(r.saldo_previsto - r.saldo_total) >= 0.01;
  const guardado = r.contas.filter((c) => !c.dia_a_dia).reduce((soma, c) => soma + c.saldo, 0);

  const saldo = r.livre ? (
    <Livre livre={r.livre} guardado={guardado} />
  ) : (
    <div>
      <p className="text-sm text-ink-2">Saldo nas contas</p>
      <Valor valor={r.saldo_total} />
      {mudaAteFim && (
        <p className="text-sm tabular text-ink-3">
          No fim do mês: <span className="font-semibold text-ink-2">{dinheiro(r.saldo_previsto)}</span>
        </p>
      )}
    </div>
  );

  const movimento = (r.entrou > 0 || r.saiu > 0) && (
    <div>
      <Progresso valor={r.entrou > 0 ? (r.saiu / r.entrou) * 100 : 100} cor={r.saiu > r.entrou ? "bg-bad" : "bg-gold"} />
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs tabular text-ink-3">
        <span>Saiu {dinheiro(r.saiu)}</span>
        <span>Entrou {dinheiro(r.entrou)}</span>
      </div>
      {r.comparacao && (
        <div className="mt-2 text-sm tabular text-ink-2">
          <Ritmo comparacao={r.comparacao} mesAnterior={MESES[(mes + 10) % 12]} />
        </div>
      )}
    </div>
  );

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      {cabecalho}
      <div className={`anim-fade mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 ${aPagar.length > 0 ? "@2xl:grid-cols-2" : ""}`}>
        <div className="space-y-5">
          {saldo}
          {movimento}
        </div>
        {aPagar.length > 0 && (
          <div className="border-t border-line pt-4 @2xl:border-t-0 @2xl:pt-0">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-2">
              <Receipt size={15} /> Para pagar
            </p>
            <ul className="space-y-2">
              {aPagar.slice(0, MAX_CONTAS).map((c) => (
                <li key={c.chave} className="flex justify-between gap-3 text-sm @sm:items-center">
                  <span className="min-w-0 @sm:flex @sm:gap-1.5">
                    <span className="block truncate">{c.nome}</span>
                    <span className={`block shrink-0 ${c.atrasada ? "text-bad" : "text-ink-3"}`}>
                      {c.atrasada ? "venceu" : "vence"} {relativo(c.data)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end @sm:flex-row @sm:items-center @sm:gap-2">
                    <span className="font-semibold tabular">{dinheiro(c.valor)}</span>
                    {c.lancamento ? (
                      <button
                        type="button"
                        aria-label={`Paguei: ${c.nome}`}
                        onClick={() => setPagando(c.lancamento ?? null)}
                        className={ACAO}
                      >
                        Paguei
                      </button>
                    ) : (
                      <Link to="/financeiro" aria-label={`Ver em Finanças: ${c.nome}`} className={ACAO}>
                        Ver
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {sobra > 0 && (
              <Link to="/financeiro" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-9">
                Mais {sobra} em Finanças
              </Link>
            )}
          </div>
        )}
      </div>
      {pagando && (
        <PagarConta key={pagando.id} conta={pagando} aoFechar={() => setPagando(null)} aoMudar={recarregar} />
      )}
    </div>
  );
}
