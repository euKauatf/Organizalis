import { useState } from "react";
import { CreditCard, Pencil, Plus } from "lucide-react";
import { Painel, Botao, Vazio, Esqueleto, AvisoErro } from "../../ui";
import { api } from "../../../lib/api";
import { useCarregar } from "../../../lib/hooks";
import { dataCurta, dinheiro } from "../../../lib/format";
import {
  STATUS_FATURA,
  hexDaCor,
  rotuloMes,
  type Cartao,
  type CategoriaFin,
  type Conta,
  type FaturaDetalhe,
  type Lancamento,
} from "../../../lib/financas";
import { SeloCartao } from "../Pecas";
import { LinhaLancamento, ListaPorDia } from "../ListaLancamentos";
import { CartaoForm } from "./CartaoForm";
import { PagarFaturaForm, type FaturaParaPagar } from "./PagarFaturaForm";

export function AbaCartoes({
  cartoes,
  contas,
  categorias,
  versao,
  inicial,
  aoMudar,
  aoEditar,
  aoApagar,
}: {
  cartoes: Cartao[];
  contas: Conta[];
  categorias: CategoriaFin[];
  versao: number;
  inicial?: { id: number; mes: string | null } | null;
  aoMudar: () => void;
  aoEditar: (l: Lancamento) => void;
  aoApagar: (l: Lancamento) => void;
}) {
  const ativos = cartoes.filter((c) => !c.arquivado);
  const [escolhido, setEscolhido] = useState<number | null>(inicial?.id ?? null);
  const [mes, setMes] = useState<string | null>(inicial?.mes ?? null);
  const [form, setForm] = useState<{ aberto: boolean; cartao: Cartao | null }>({ aberto: false, cartao: null });
  const [pagar, setPagar] = useState<FaturaParaPagar | null>(null);
  const [verAnteriores, setVerAnteriores] = useState(false);

  const id = ativos.some((c) => c.id === escolhido) ? escolhido : (ativos[0]?.id ?? null);

  const detalhe = useCarregar(
    async () => (id ? api<FaturaDetalhe>(`/api/financas/cartoes/${id}/fatura${mes ? `?mes=${mes}` : ""}`) : null),
    [id, mes, versao],
    null as FaturaDetalhe | null,
    { aoVoltar: true },
  );

  const escolher = (novo: number) => {
    setEscolhido(novo);
    setMes(null);
    setVerAnteriores(false);
  };

  const depoisDeMudar = (novoId?: number) => {
    if (novoId) escolher(novoId);
    aoMudar();
    detalhe.recarregar();
  };

  if (ativos.length === 0) {
    return (
      <>
        <Painel>
          <Vazio
            icone={<CreditCard size={30} />}
            titulo="Nenhum cartão de crédito"
            texto="Cadastre o cartão com os dias de fechamento e vencimento. As compras entram como gasto no dia em que foram feitas, e a fatura mostra quanto pagar e quando."
            acao={<Botao onClick={() => setForm({ aberto: true, cartao: null })}>Adicionar cartão</Botao>}
          />
        </Painel>
        {form.aberto && (
          <CartaoForm cartao={null} contas={contas} aoFechar={() => setForm({ aberto: false, cartao: null })} aoMudar={depoisDeMudar} />
        )}
      </>
    );
  }

  const d = detalhe.dados && detalhe.dados.cartao.id === id ? detalhe.dados : null;
  const cartao = d?.cartao ?? ativos.find((c) => c.id === id)!;
  const f = d?.fatura;
  const status = f ? STATUS_FATURA[f.status] : null;
  const usadoPct = d && cartao.limite > 0 ? Math.min(100, (d.usado / cartao.limite) * 100) : 0;
  const contaPagamento = contas.find((c) => c.id === cartao.conta_pagamento_id)?.nome;
  const pendenteAntiga = (x: { mes: string; status: string }) => x.status === "fechada" || x.status === "vencida";
  const listadas = d
    ? d.faturas.filter((x) => verAnteriores || x.mes >= d.aberta || x.mes === f?.mes || pendenteAntiga(x))
    : [];
  const escondidas = d ? d.faturas.length - listadas.length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {ativos.map((c) => {
          const marcado = c.id === id;
          return (
            <button
              key={c.id}
              onClick={() => escolher(c.id)}
              aria-pressed={marcado}
              className={`inline-flex items-center gap-2 min-h-11 pl-1.5 pr-4 rounded-xl border text-sm font-semibold transition-colors ${
                marcado ? "border-ink bg-surface text-ink" : "border-line text-ink-2 hover:border-ink-3 hover:text-ink"
              }`}
            >
              <SeloCartao cor={c.cor} tamanho={30} />
              {c.nome}
            </button>
          );
        })}
        <Botao variante="fantasma" tamanho="sm" onClick={() => setForm({ aberto: true, cartao: null })}>
          <Plus size={15} /> Cartão
        </Botao>
      </div>

      {detalhe.erro && <AvisoErro texto={detalhe.erro} aoTentar={detalhe.recarregar} />}

      <div className="grid gap-6 xl:grid-cols-[5fr_7fr] xl:grid-rows-[auto_1fr] items-start">
          <Painel className="p-5 sm:p-6 min-w-0 xl:col-start-1 xl:row-start-1">
            <div className="flex items-start gap-3">
              <SeloCartao cor={cartao.cor} tamanho={42} />
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-lg leading-snug truncate">{cartao.nome}</h2>
                <p className="text-xs text-ink-3">
                  Fecha dia {cartao.dia_fechamento} · vence dia {cartao.dia_vencimento}
                  {contaPagamento ? ` · paga com ${contaPagamento}` : ""}
                </p>
              </div>
              <button
                onClick={() => setForm({ aberto: true, cartao })}
                aria-label={`Editar cartão ${cartao.nome}`}
                className="grid place-items-center w-11 h-11 mouse:w-8 mouse:h-8 -mr-1.5 -mt-1 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2"
              >
                <Pencil size={15} />
              </button>
            </div>
            {cartao.limite > 0 ? (
              <div className="mt-5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-ink-2">Limite usado</span>
                  <span className="tabular text-ink-3">
                    {d ? dinheiro(d.usado) : "…"} de {dinheiro(cartao.limite)}
                  </span>
                </div>
                <div
                  className="mt-2 h-2.5 rounded-full bg-surface-2 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.round(usadoPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Limite usado"
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${usadoPct}%`, background: usadoPct >= 90 ? "var(--bad)" : hexDaCor(cartao.cor) }}
                  />
                </div>
                <p className="mt-2 text-sm tabular">
                  <span className="text-ink-2">Disponível </span>
                  <span className={`font-semibold ${d && d.disponivel < 0 ? "text-bad" : ""}`}>{d ? dinheiro(d.disponivel) : "…"}</span>
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-ink-3">Sem limite informado. Edite o cartão para acompanhar quanto ainda pode gastar.</p>
            )}
          </Painel>

          {d && d.faturas.length > 0 && (
            <Painel className="p-2 sm:p-3 min-w-0 order-2 xl:order-none xl:col-start-1 xl:row-start-2">
              <h2 className="section-title px-2 pt-2 pb-1">Faturas</h2>
              {escondidas > 0 && (
                <button onClick={() => setVerAnteriores(true)} className="w-full text-left px-2.5 py-2 text-sm font-medium text-ink-2 hover:text-ink">
                  Ver {escondidas} {escondidas === 1 ? "fatura anterior" : "faturas anteriores"}
                </button>
              )}
              <ul className="xl:max-h-[420px] xl:overflow-y-auto">
                {listadas.map((x) => {
                  const marcada = x.mes === f?.mes;
                  const futura = x.mes > d.aberta && x.status === "aberta";
                  const st = futura ? { rotulo: "Futura", classe: "text-ink-3 bg-surface-2" } : STATUS_FATURA[x.status];
                  return (
                    <li key={x.mes}>
                      <button
                        onClick={() => setMes(x.mes)}
                        aria-current={marcada}
                        className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-left transition-colors ${
                          marcada ? "bg-surface-2" : "hover:bg-surface-2/60"
                        }`}
                      >
                        <span className="w-16 shrink-0 font-semibold text-sm capitalize">{rotuloMes(x.mes)}</span>
                        <span className={`shrink-0 text-micro font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 ${st.classe}`}>
                          {x.mes === d.aberta && x.status !== "paga" ? "Atual" : st.rotulo}
                        </span>
                        <span className="flex-1" />
                        <span className="text-right tabular">
                          <span className={`block text-sm font-semibold ${x.total > 0 ? "" : "text-ink-3"}`}>{dinheiro(x.total)}</span>
                          {x.previsto > 0.004 && <span className="block text-xs text-ink-3">+ {dinheiro(x.previsto)} previstos</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Painel>
          )}

        <Painel className="p-5 sm:p-6 min-w-0 order-1 xl:order-none xl:col-start-2 xl:row-start-1 xl:row-span-2">
          {!f || detalhe.carregando ? (
            <div className="space-y-3">
              <Esqueleto className="h-10 w-48" />
              <Esqueleto className="h-24" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="section-title">Fatura de {rotuloMes(f.mes)}</h2>
                    {status && (
                      <span className={`text-micro font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 ${status.classe}`}>
                        {status.rotulo}
                      </span>
                    )}
                  </div>
                  <p className="font-display text-4xl font-bold tracking-tight tabular mt-2">{dinheiro(f.total)}</p>
                  <p className="text-sm text-ink-3 mt-1">
                    Fecha {dataCurta(f.fechamento)} · vence {dataCurta(f.vencimento)}
                  </p>
                  {f.pago > 0 && (
                    <p className="text-sm text-ink-2 mt-1 tabular">
                      Pago {dinheiro(f.pago)}
                      {f.restante > 0.004 ? ` · falta ${dinheiro(f.restante)}` : ""}
                    </p>
                  )}
                  {f.previsto > 0.004 && <p className="text-sm text-ink-2 mt-1 tabular">Mais {dinheiro(f.previsto)} previstos até fechar</p>}
                </div>
                {f.restante > 0.004 && (
                  <Botao
                    onClick={() =>
                      setPagar({
                        cartaoId: cartao.id,
                        nome: cartao.nome,
                        mes: f.mes,
                        restante: f.restante,
                        contaPadrao: cartao.conta_pagamento_id,
                      })
                    }
                  >
                    Pagar fatura
                  </Botao>
                )}
              </div>

              <div className="mt-6">
                {d.itens.length === 0 ? (
                  <p className="text-sm text-ink-3 py-6 text-center">Nenhuma compra nessa fatura.</p>
                ) : (
                  <ListaPorDia
                    lancamentos={[...d.itens].reverse()}
                    contas={contas}
                    categorias={categorias}
                    cartoes={cartoes}
                    aoEditar={aoEditar}
                    aoApagar={aoApagar}
                    aoPagar={() => {}}
                  />
                )}
              </div>

              {d.pagamentos.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-ink-2 border-b border-line pb-1.5">Pagamentos</h3>
                  <ul className="divide-y divide-line">
                    {d.pagamentos.map((p) => (
                      <LinhaLancamento key={p.id} l={p} contas={contas} categorias={categorias} cartoes={cartoes} aoApagar={aoApagar} />
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Painel>
      </div>

      {form.aberto && (
        <CartaoForm
          key={form.cartao?.id ?? "novo"}
          cartao={form.cartao}
          contas={contas}
          aoFechar={() => setForm({ aberto: false, cartao: null })}
          aoMudar={depoisDeMudar}
        />
      )}
      {pagar && <PagarFaturaForm fatura={pagar} contas={contas} aoFechar={() => setPagar(null)} aoMudar={depoisDeMudar} />}
    </div>
  );
}
