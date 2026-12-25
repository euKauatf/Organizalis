import { ChevronRight } from "lucide-react";
import { Painel, Vazio, Botao, Esqueleto } from "../ui";
import { dinheiro, hojeISO } from "../../lib/format";
import { hexDaCor, ritmoMeta, type Cartao, type CategoriaFin, type Conta, type Fatura, type Lancamento, type Meta, type ResumoCartao, type ResumoFinancas } from "../../lib/financas";
import { LinhaLancamento } from "./ListaLancamentos";
import { SeloCategoria } from "./Pecas";
import { CartaoLivre } from "./visao/CartaoLivre";
import { ParaOndeFoi } from "./visao/ParaOndeFoi";
import { RitmoDoMes } from "./visao/RitmoDoMes";
import { Vencimentos } from "./visao/Vencimentos";

export function PainelMes({
  resumo,
  lancamentos,
  contas,
  categorias,
  cartoes,
  metas,
  ano,
  mes,
  nomeMes,
  aoNovo,
  aoEditar,
  aoPagar,
  aoVerTodos,
  aoVerMetas,
  aoPagarFatura,
  aoVerFatura,
  comOrcamento = false,
}: {
  resumo: ResumoFinancas;
  lancamentos: Lancamento[];
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  metas: Meta[] | null;
  ano: number;
  mes: number;
  nomeMes: string;
  aoNovo: () => void;
  aoEditar: (l: Lancamento) => void;
  aoPagar: (l: Lancamento) => void;
  aoVerTodos: () => void;
  aoVerMetas: () => void;
  aoPagarFatura: (c: ResumoCartao, f: Fatura) => void;
  aoVerFatura: (c: ResumoCartao, f: Fatura) => void;
  comOrcamento?: boolean;
}) {
  const hoje = hojeISO();
  const futuro = resumo.mes > hoje.slice(0, 7);
  const semVencimentos = resumo.pendentes.length === 0 && resumo.cartoes.every((c) => c.em_aberto.length === 0);
  const encerrado = resumo.mes < hoje.slice(0, 7) && semVencimentos;
  const ultimos = lancamentos.filter((l) => l.pago && l.data.slice(0, 10) <= hoje).slice(0, 6);
  const metasAbertas = (metas ?? []).filter((m) => !m.concluida_em).slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <CartaoLivre resumo={resumo} nomeMes={nomeMes} futuro={futuro} />
        <RitmoDoMes resumo={resumo} ano={ano} mes={mes} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start">
        <div className="contents xl:grid xl:grid-cols-[minmax(0,1fr)] xl:gap-6">
          {!encerrado && (
            <Vencimentos
              resumo={resumo}
              contas={contas}
              categorias={categorias}
              cartoes={cartoes}
              nomeMes={nomeMes}
              aoEditar={aoEditar}
              aoPagar={aoPagar}
              aoPagarFatura={aoPagarFatura}
              aoVerFatura={aoVerFatura}
            />
          )}
          <Painel className="p-4 sm:p-6 min-w-0 order-3 xl:order-none">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="section-title">Últimos lançamentos</h2>
              {lancamentos.length > ultimos.length && (
                <Botao variante="fantasma" tamanho="sm" className="-mr-3" onClick={aoVerTodos}>
                  Ver todos <ChevronRight size={15} />
                </Botao>
              )}
            </div>
            {ultimos.length === 0 ? (
              <Vazio
                titulo={lancamentos.length > 0 ? `Nada aconteceu ainda em ${nomeMes}` : `Nada lançado em ${nomeMes}`}
                texto={lancamentos.length > 0 ? "Por enquanto só há lançamentos com data futura ou previstos." : "Registre o que entra e o que sai para o mês tomar forma."}
                acao={<Botao onClick={aoNovo}>Adicionar lançamento</Botao>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {ultimos.map((l) => (
                  <LinhaLancamento key={l.id} l={l} contas={contas} categorias={categorias} cartoes={cartoes} aoEditar={aoEditar} />
                ))}
              </ul>
            )}
          </Painel>
        </div>

        <div className="contents xl:grid xl:grid-cols-[minmax(0,1fr)] xl:gap-6">
          <ParaOndeFoi resumo={resumo} comOrcamento={comOrcamento} />
          <Painel className="p-4 sm:p-6 min-w-0 order-4 xl:order-none">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="section-title">Metas</h2>
              {metas && (
                <Botao variante="fantasma" tamanho="sm" className="-mr-3" onClick={aoVerMetas}>
                  {metas.length ? "Ver todas" : "Criar"} <ChevronRight size={15} />
                </Botao>
              )}
            </div>
            {!metas ? (
              <Esqueleto className="h-24 w-full" />
            ) : metasAbertas.length === 0 ? (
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
        </div>
      </div>
    </div>
  );
}
