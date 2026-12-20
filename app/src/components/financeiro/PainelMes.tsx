import { ArrowDownLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import { Painel, Vazio, Botao } from "../ui";
import { dinheiro, inicioDoDia, lerData, relativo } from "../../lib/format";
import { detalheLancamento, hexDaCor, nivelOrcamento, ritmoMeta, rotuloMes, type Cartao, type Meta, type CategoriaFin, type Conta, type Lancamento, type ResumoCartao, type ResumoFinancas } from "../../lib/financas";
import { LinhaLancamento } from "./ListaLancamentos";
import { SeloCartao, SeloCategoria, ValorLancamento, Variacao } from "./Pecas";

export function PainelMes({
  resumo,
  lancamentos,
  contas,
  categorias,
  cartoes,
  nomeMes,
  aoNovo,
  aoEditar,
  aoApagar,
  aoPagar,
  aoVerTodos,
  metas,
  aoVerMetas,
  aoPagarFatura,
  comOrcamento = false,
}: {
  resumo: ResumoFinancas;
  lancamentos: Lancamento[];
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  nomeMes: string;
  aoNovo: () => void;
  aoEditar: (l: Lancamento) => void;
  aoApagar: (l: Lancamento) => void;
  aoPagar: (l: Lancamento) => void;
  aoVerTodos: () => void;
  metas: Meta[];
  aoVerMetas: () => void;
  aoPagarFatura: (c: ResumoCartao) => void;
  comOrcamento?: boolean;
}) {
  const faturas = resumo.cartoes.filter((c) => c.fatura.restante > 0.004 || c.atrasado > 0.004);
  const metasAbertas = metas.filter((m) => !m.concluida_em).slice(0, 3);
  const ultimos = lancamentos.slice(0, 8);
  const maiorCategoria = resumo.por_categoria[0]?.total ?? 0;
  const gastoPct = resumo.entrou > 0 ? Math.round((resumo.saiu / resumo.entrou) * 100) : null;
  const mudaAteFim = Math.abs(resumo.saldo_previsto - resumo.saldo_total) >= 0.01;
  const hoje = inicioDoDia();

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="rounded-2xl bg-leaf text-leaf-ink p-5 sm:p-6 flex flex-col">
          <p className="text-sm opacity-75">Saldo nas contas</p>
          <p
            className={`font-display text-4xl sm:text-[2.6rem] font-bold tracking-tight tabular mt-1 ${
              resumo.saldo_total < 0 ? "text-[#ee8b7f]" : ""
            }`}
          >
            {dinheiro(resumo.saldo_total)}
          </p>
          {mudaAteFim && (
            <p className="text-sm opacity-75 mt-1 tabular">
              Fim de {nomeMes}, com os previstos: <span className="font-semibold opacity-100">{dinheiro(resumo.saldo_previsto)}</span>
            </p>
          )}
          <ul className="mt-5 pt-4 border-t border-white/15 space-y-2.5 text-sm">
            {resumo.contas.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: hexDaCor(c.cor) }} />
                <span className="flex-1 truncate opacity-85">{c.nome}</span>
                <span className={`tabular font-semibold ${c.saldo < 0 ? "text-[#ee8b7f]" : ""}`}>{dinheiro(c.saldo)}</span>
              </li>
            ))}
          </ul>
        </section>

        <Painel className="flex flex-col">
          <div className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line flex-1">
            <div className="p-5 sm:p-6">
              <p className="text-sm text-ink-2 flex items-center gap-1.5">
                <ArrowDownLeft size={16} className="text-good" /> Entrou
              </p>
              <p className="font-display text-2xl xl:text-[1.6rem] font-bold tracking-tight tabular mt-1 whitespace-nowrap">{dinheiro(resumo.entrou)}</p>
              <p className="text-xs mt-1.5 tabular">
                <Variacao atual={resumo.entrou} anterior={resumo.anterior.entrou} />
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-sm text-ink-2 flex items-center gap-1.5">
                <ArrowUpRight size={16} className="text-bad" /> Saiu
              </p>
              <p className="font-display text-2xl xl:text-[1.6rem] font-bold tracking-tight tabular mt-1 whitespace-nowrap">{dinheiro(resumo.saiu)}</p>
              <p className="text-xs mt-1.5 tabular">
                <Variacao atual={resumo.saiu} anterior={resumo.anterior.saiu} gasto />
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-sm text-ink-2">Sobrou no mês</p>
              <p className={`font-display text-2xl xl:text-[1.6rem] font-bold tracking-tight tabular mt-1 whitespace-nowrap ${resumo.resultado < 0 ? "text-bad" : ""}`}>
                {dinheiro(resumo.resultado)}
              </p>
              <p className="text-xs mt-1.5 text-ink-3">
                {gastoPct === null ? "Nenhuma entrada neste mês" : `${gastoPct}% do que entrou já saiu`}
              </p>
            </div>
          </div>
          {(resumo.a_pagar > 0 || resumo.a_receber > 0) && (
            <div className="border-t border-line px-5 sm:px-6 py-3 flex flex-wrap gap-x-6 gap-y-1 text-sm tabular">
              {resumo.a_pagar > 0 && (
                <span className="text-ink-2">
                  Falta pagar <span className="font-semibold text-ink">{dinheiro(resumo.a_pagar)}</span>
                </span>
              )}
              {resumo.a_receber > 0 && (
                <span className="text-ink-2">
                  Falta receber <span className="font-semibold text-good">{dinheiro(resumo.a_receber)}</span>
                </span>
              )}
            </div>
          )}
        </Painel>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] items-start">
        <Painel className="p-4 sm:p-6 min-w-0">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="section-title">Últimos lançamentos</h2>
            {lancamentos.length > ultimos.length && (
              <Botao variante="fantasma" tamanho="sm" onClick={aoVerTodos}>
                Ver todos os {lancamentos.length} <ChevronRight size={15} />
              </Botao>
            )}
          </div>
          {ultimos.length === 0 ? (
            <Vazio
              titulo={`Nada lançado em ${nomeMes}`}
              texto="Registre o que entra e o que sai para o mês tomar forma."
              acao={<Botao onClick={aoNovo}>Adicionar lançamento</Botao>}
            />
          ) : (
            <ul className="divide-y divide-line">
              {ultimos.map((l) => (
                <LinhaLancamento key={l.id} l={l} contas={contas} categorias={categorias} cartoes={cartoes} aoEditar={aoEditar} aoApagar={aoApagar} />
              ))}
            </ul>
          )}
        </Painel>

        <div className="grid gap-6 items-start min-w-0 md:grid-cols-2 xl:grid-cols-1">
          {(resumo.pendentes.length > 0 || faturas.length > 0) && (
            <Painel className="p-5">
              <h2 className="section-title mb-3">Para pagar e receber</h2>
              <ul className="space-y-3">
                {faturas.map((c) => {
                  const vencida = c.fatura.status === "vencida" || c.atrasado > 0.004;
                  const valor = Math.max(0, c.fatura.restante) + c.atrasado;
                  return (
                    <li key={`fatura-${c.id}`} className="flex items-center gap-3">
                      <SeloCartao cor={c.cor} tamanho={32} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">Fatura {c.nome}</p>
                        <p className={`text-xs truncate ${vencida ? "text-bad font-semibold" : "text-ink-3"}`}>
                          {c.atrasado > 0.004
                            ? `${dinheiro(c.atrasado)} de faturas anteriores`
                            : `${vencida ? "Venceu" : "Vence"} ${relativo(c.fatura.vencimento)} · ${rotuloMes(c.fatura.mes)}`}
                        </p>
                      </div>
                      <span className="tabular font-semibold whitespace-nowrap text-sm">− {dinheiro(valor)}</span>
                      <Botao variante="secundario" tamanho="sm" onClick={() => aoPagarFatura(c)}>
                        Pagar
                      </Botao>
                    </li>
                  );
                })}
                {resumo.pendentes.slice(0, 6).map((l) => {
                  const atrasado = lerData(l.data) < hoje;
                  return (
                    <li key={l.id} className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{l.descricao}</p>
                        <p className={`text-xs truncate ${atrasado ? "text-bad font-semibold" : "text-ink-3"}`}>
                          {atrasado ? "Atrasado, " : ""}
                          {relativo(l.data)} · {detalheLancamento(l, contas, categorias, cartoes)}
                        </p>
                      </div>
                      <ValorLancamento l={l} className="text-sm" />
                      <Botao variante="secundario" tamanho="sm" onClick={() => aoPagar(l)}>
                        {l.tipo === "entrada" ? "Recebi" : "Paguei"}
                      </Botao>
                    </li>
                  );
                })}
              </ul>
            </Painel>
          )}

          <Painel className="p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="section-title">Metas</h2>
              <Botao variante="fantasma" tamanho="sm" onClick={aoVerMetas}>
                {metas.length ? "Ver todas" : "Criar"} <ChevronRight size={15} />
              </Botao>
            </div>
            {metasAbertas.length === 0 ? (
              <p className="text-sm text-ink-3">
                {metas.length ? "Todas as metas foram cumpridas." : "Nenhuma meta ainda. Diga quanto quer juntar e até quando."}
              </p>
            ) : (
              <ul className="space-y-3.5">
                {metasAbertas.map((m) => {
                  const r = ritmoMeta(m);
                  return (
                    <li key={m.id} className="flex items-center gap-3">
                      <SeloCategoria cor={m.cor} icone={m.icone} tamanho={32} />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-sm mb-1 gap-2">
                          <span className="font-medium truncate">{m.titulo}</span>
                          <span className="tabular text-ink-3 shrink-0 text-xs">
                            {dinheiro(m.guardado)} de {dinheiro(m.valor_alvo)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${r.pct}%`, background: hexDaCor(m.cor) }} />
                        </div>
                        {r.porMes !== null && (
                          <p className={`text-xs mt-1 tabular ${r.noRitmo ? "text-good" : "text-ink-3"}`}>
                            {r.noRitmo ? "No ritmo neste mês" : `Faltam ${dinheiro(Math.max(0, r.porMes - m.guardado_mes))} neste mês`}
                          </p>
                        )}
                        {r.prazoPassou && <p className="text-xs mt-1 text-bad">Prazo passou</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Painel>

          <Painel className="p-5">
            <h2 className="section-title mb-4">Para onde foi</h2>
            {resumo.por_categoria.length === 0 ? (
              <p className="text-sm text-ink-3">Sem saídas neste mês.</p>
            ) : (
              <ul className="space-y-3.5">
                {resumo.por_categoria.map((g) => {
                  const limite = comOrcamento ? g.limite : null;
                  const nivel = limite ? nivelOrcamento(g.total, limite) : null;
                  const largura = limite ? Math.min(100, (g.total / limite) * 100) : maiorCategoria ? (g.total / maiorCategoria) * 100 : 0;
                  const corBarra = nivel === "estourou" ? "var(--bad)" : nivel === "perto" ? "var(--gold)" : hexDaCor(g.cor);
                  return (
                    <li key={g.categoria_id ?? "sem"} className="flex items-center gap-3">
                      <SeloCategoria cor={g.cor} icone={g.icone} tamanho={32} />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-sm mb-1 gap-2">
                          <span className="font-medium truncate">{g.nome ?? "Sem categoria"}</span>
                          <span className={`tabular shrink-0 ${nivel === "estourou" ? "text-bad font-semibold" : "text-ink-2"}`}>
                            {dinheiro(g.total)}{" "}
                            <span className="text-ink-3 text-xs font-normal">
                              {limite ? `de ${dinheiro(limite)}` : `${resumo.saiu > 0 ? Math.round((g.total / resumo.saiu) * 100) : 0}%`}
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${largura}%`, background: corBarra }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Painel>
        </div>
      </div>
    </div>
  );
}
