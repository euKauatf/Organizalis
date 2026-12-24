import { lazy, Suspense, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Wallet } from "lucide-react";
import { CabecalhoPagina, Botao, BotaoIcone, AvisoErro, Confirmar, Modal, Campo, Painel, Seletor } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { MoldeLista, MoldePainelMes } from "../components/layout/Moldes";
import { PainelMes } from "../components/financeiro/PainelMes";
import { AbaLancamentos } from "../components/financeiro/AbaLancamentos";
import { AbaAjustes } from "../components/financeiro/AbaAjustes";
import { AbasFinancas } from "../components/financeiro/AbasFinancas";
import { AbaRecorrentes } from "../components/financeiro/recorrentes/AbaRecorrentes";
import { AbaMetas } from "../components/financeiro/metas/AbaMetas";
import { AbaCartoes } from "../components/financeiro/cartoes/AbaCartoes";
import { PagarFaturaForm, type FaturaParaPagar } from "../components/financeiro/cartoes/PagarFaturaForm";
import { LancamentoForm } from "../components/financeiro/LancamentoForm";
import { LancamentoLigado } from "../components/financeiro/LancamentoLigado";
import { AbaOrcamento } from "../components/financeiro/avancado/AbaOrcamento";
import { TabelaLancamentos } from "../components/financeiro/avancado/TabelaLancamentos";
import { useSalvo } from "../lib/armazenamento";
import { api, ApiError, mensagemDeErro } from "../lib/api";
import { useCarregar } from "../lib/hooks";
import { capitalizar, hojeISO, mesReferencia, MESES } from "../lib/format";
import {
  lerValor,
  ligadoAOutraArea,
  valorParaCampo,
  type Cartao,
  type CategoriaFin,
  type Compra,
  type Conta,
  type Fatura,
  type Lancamento,
  type LancamentoDados,
  type Meta,
  MODO_FINANCAS_CHAVE,
  type ModoFinancas,
  type ResumoCartao,
  type ResumoFinancas,
} from "../lib/financas";

type Aba = "geral" | "lancamentos" | "recorrentes" | "cartoes" | "metas" | "orcamento" | "relatorios" | "ajustes";

const AbaRelatorios = lazy(() => import("../components/financeiro/avancado/AbaRelatorios").then((m) => ({ default: m.AbaRelatorios })));

const ABAS_AVANCADAS: Aba[] = ["orcamento", "relatorios"];
const ABAS_COM_MES: Aba[] = ["geral", "lancamentos", "orcamento", "relatorios"];

const RESUMO_VAZIO: ResumoFinancas = {
  mes: "",
  contas: [],
  saldo_total: 0,
  saldo_previsto: 0,
  entrou: 0,
  saiu: 0,
  resultado: 0,
  a_receber: 0,
  a_pagar: 0,
  comparacao: null,
  livre: null,
  ritmo: { atual: [], anterior: [] },
  por_categoria: [],
  pendentes: [],
  cartoes: [],
};

export function Financeiro() {
  const toast = useToast();
  const agora = new Date();
  const [ano, setAno] = useState(agora.getFullYear());
  const [mes, setMes] = useState(agora.getMonth() + 1);
  const [abaEscolhida, setAba] = useState<Aba>("geral");
  const [modo, setModo] = useSalvo<ModoFinancas>(MODO_FINANCAS_CHAVE, "basico");
  const avancado = modo === "avancado";
  const aba: Aba = !avancado && ABAS_AVANCADAS.includes(abaEscolhida) ? "geral" : abaEscolhida;
  const [form, setForm] = useState<{ aberto: boolean; l: Lancamento | null; compra?: Compra | null }>({ aberto: false, l: null });
  const [ligado, setLigado] = useState<Lancamento | null>(null);
  const [versao, setVersao] = useState(0);
  const [focoCartao, setFocoCartao] = useState<{ id: number; mes: string | null; n: number } | null>(null);
  const [pagarFatura, setPagarFatura] = useState<FaturaParaPagar | null>(null);
  const [paraApagar, setParaApagar] = useState<Lancamento | null>(null);
  const [paraPagar, setParaPagar] = useState<Lancamento | null>(null);
  const [contaNova, setContaNova] = useState(false);
  const [editarRecorrente, setEditarRecorrente] = useState<number | null>(null);

  const ref = mesReferencia(ano, mes);
  const nomeMes = MESES[mes - 1];

  const metas = useCarregar(() => api<Meta[]>("/api/financas/metas"), [], [] as Meta[], { aoVoltar: true });

  const base = useCarregar(
    async () => {
      const [contas, categorias, cartoes] = await Promise.all([
        api<Conta[]>("/api/financas/contas"),
        api<CategoriaFin[]>("/api/financas/categorias"),
        api<Cartao[]>("/api/financas/cartoes"),
      ]);
      return { contas, categorias, cartoes };
    },
    [],
    { contas: [] as Conta[], categorias: [] as CategoriaFin[], cartoes: [] as Cartao[] },
    { aoVoltar: true },
  );

  const doMes = useCarregar(
    async () => {
      const [resumo, lancamentos] = await Promise.all([
        api<ResumoFinancas>(`/api/financas/resumo?mes=${ref}`),
        api<Lancamento[]>(`/api/financas/lancamentos?mes=${ref}`),
      ]);
      return {
        resumo: {
          ...RESUMO_VAZIO,
          ...resumo,
          cartoes: resumo.cartoes.map((c) => ({ ...c, em_aberto: c.em_aberto ?? [] })),
        },
        lancamentos,
      };
    },
    [ref],
    { resumo: RESUMO_VAZIO, lancamentos: [] as Lancamento[] },
    { aoVoltar: true },
  );

  const recarregar = () => {
    base.recarregar();
    metas.recarregar();
    doMes.recarregar();
    setVersao((v) => v + 1);
  };

  const mudouLancamentos = () => {
    doMes.recarregar();
    setVersao((v) => v + 1);
  };

  const falhou = (e: unknown) => {
    toast(mensagemDeErro(e), "erro");
    if (e instanceof ApiError && e.status === 404) mudouLancamentos();
  };

  const abrirEdicao = async (l: Lancamento) => {
    if (ligadoAOutraArea(l)) return setLigado(l);
    if (l.tipo === "saida" && l.cartao_id) {
      try {
        const compra = await api<Compra>(`/api/financas/lancamentos/${l.id}/compra`);
        setForm({ aberto: true, l, compra });
      } catch (e) {
        falhou(e);
      }
      return;
    }
    setForm({ aberto: true, l });
  };

  const abrirFatura = (id: number, mesDela: string | null) => {
    setFocoCartao((foco) => ({ id, mes: mesDela, n: (foco?.n ?? 0) + 1 }));
    setAba("cartoes");
  };

  const verFatura = (c: ResumoCartao, f: Fatura) => abrirFatura(c.id, f.mes);

  const pagarFaturaDoResumo = (c: ResumoCartao, f: Fatura) =>
    setPagarFatura({ cartaoId: c.id, nome: c.nome, mes: f.mes, restante: f.restante, contaPadrao: c.conta_pagamento_id });

  const mudarMes = (delta: number) => {
    const d = new Date(ano, mes - 1 + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth() + 1);
  };

  const semContas = base.pronto && base.dados.contas.length === 0;

  const novoLancamento = () => {
    if (semContas) {
      setAba("ajustes");
      setContaNova(true);
      return;
    }
    setForm({ aberto: true, l: null });
  };

  const salvarLancamento = async (d: LancamentoDados): Promise<boolean> => {
    try {
      if (form.l) {
        await api(`/api/financas/lancamentos/${form.l.id}`, { method: "PUT", body: d });
        toast(d.repetir ? "Lançamento atualizado. Agora ele se repete todo mês." : "Lançamento atualizado.");
      } else {
        await api("/api/financas/lancamentos", { method: "POST", body: d });
        toast(
          d.repetir
            ? "Registrado. Vai se repetir todo mês."
            : d.cartao_id
            ? d.parcelas && d.parcelas > 1
              ? `Compra em ${d.parcelas}x registrada.`
              : "Compra no cartão registrada."
            : d.tipo === "entrada"
              ? "Entrada registrada."
              : d.tipo === "saida"
                ? "Saída registrada."
                : "Transferência registrada.",
        );
      }
      setForm({ aberto: false, l: null });
      setVersao((v) => v + 1);
      if (aba !== "cartoes" && !d.data.startsWith(ref)) {
        const [a, m] = d.data.split("-").map(Number);
        setAno(a);
        setMes(m);
      } else {
        doMes.recarregar();
      }
      return true;
    } catch (e) {
      falhou(e);
      return false;
    }
  };

  const apagarLancamento = async (l: Lancamento) => {
    try {
      await api(`/api/financas/lancamentos/${l.id}`, { method: "DELETE" });
      toast(l.parcela_total ? "Compra apagada." : l.meta_id ? "Movimento apagado." : l.tipo === "pagamento_fatura" ? "Pagamento apagado." : "Lançamento apagado.");
      mudouLancamentos();
      if (l.meta_id) metas.recarregar();
    } catch (e) {
      falhou(e);
    }
  };

  const confirmarPagamento = async (valor: number, data: string) => {
    if (!paraPagar) return;
    try {
      await api(`/api/financas/lancamentos/${paraPagar.id}/pagar`, { method: "PUT", body: { pago: true, valor, data } });
      toast(paraPagar.tipo === "entrada" ? "Marcado como recebido." : "Marcado como pago.");
      setParaPagar(null);
      doMes.recarregar();
    } catch (e) {
      falhou(e);
    }
  };

  const erro = base.erro ?? doMes.erro ?? metas.erro;

  return (
    <>
      <CabecalhoPagina
        titulo="Finanças"
        subtitulo="Quanto você tem, o que entrou, o que saiu e o que ainda vem."
        acoesAoLado={!ABAS_COM_MES.includes(aba)}
        acoes={
          <>
            {ABAS_COM_MES.includes(aba) && (
              <div className="flex items-center gap-1 bg-surface border border-line rounded-xl p-1 max-sm:flex-1 max-sm:p-0">
                <BotaoIcone rotulo="Mês anterior" onClick={() => mudarMes(-1)}>
                  <ChevronLeft size={18} />
                </BotaoIcone>
                <span className="min-w-0 flex-1 text-center whitespace-nowrap sm:min-w-[128px] font-semibold text-sm tabular" aria-live="polite">
                  {capitalizar(nomeMes)} {ano}
                </span>
                <BotaoIcone rotulo="Próximo mês" onClick={() => mudarMes(1)}>
                  <ChevronRight size={18} />
                </BotaoIcone>
              </div>
            )}
            <Botao onClick={novoLancamento}>
              <Plus size={18} />
              <span className="sm:hidden">Lançar</span>
              <span className="max-sm:hidden">Lançamento</span>
            </Botao>
          </>
        }
      />

      <div className="mb-6 flex flex-col-reverse xl:flex-row xl:items-center justify-between gap-3">
        <AbasFinancas<Aba>
          key={modo}
          atual={aba}
          aoMudar={(nova) => {
            setFocoCartao(null);
            setEditarRecorrente(null);
            setAba(nova);
          }}
          abas={[
            { id: "geral", rotulo: "Visão geral", curto: "Geral" },
            { id: "lancamentos", rotulo: "Lançamentos" },
            { id: "recorrentes", rotulo: "Recorrentes" },
            { id: "cartoes", rotulo: "Cartões" },
            { id: "metas", rotulo: "Metas" },
            ...(avancado
              ? [
                  { id: "orcamento" as const, rotulo: "Orçamento" },
                  { id: "relatorios" as const, rotulo: "Relatórios" },
                ]
              : []),
            { id: "ajustes", rotulo: "Contas e categorias", curto: "Contas" },
          ]}
        />
        <Seletor
          rotulo="Modo"
          pequeno
          className="shrink-0 max-sm:hidden xl:self-auto sm:self-end"
          opcoes={[
            { id: "basico", rotulo: "Básico" },
            { id: "avancado", rotulo: "Avançado" },
          ]}
          atual={modo}
          aoMudar={setModo}
        />
      </div>

      {erro && (
        <div className="mb-6">
          <AvisoErro texto={erro} aoTentar={recarregar} />
        </div>
      )}

      {semContas && (aba === "geral" || aba === "lancamentos" || aba === "recorrentes") ? (
        <Painel>
          <div className="flex flex-col items-center text-center px-6 py-14">
            <span className="grid place-items-center w-14 h-14 rounded-2xl bg-surface-2 text-ink-2 mb-4">
              <Wallet size={26} />
            </span>
            <p className="font-semibold text-lg">Comece pelas suas contas</p>
            <p className="text-sm text-ink-3 mt-1 max-w-sm">
              Cadastre onde o seu dinheiro está (banco, poupança, carteira) com o saldo de hoje. Depois é só lançar o que entra e o que sai.
            </p>
            <Botao
              className="mt-5"
              onClick={() => {
                setAba("ajustes");
                setContaNova(true);
              }}
            >
              <Plus size={17} /> Criar primeira conta
            </Botao>
          </div>
        </Painel>
      ) : (
        <>
          {aba === "geral" &&
            (!doMes.pronto || !base.pronto ? (
              <MoldePainelMes parado={!!erro} />
            ) : (
              <PainelMes
                resumo={doMes.dados.resumo}
                lancamentos={doMes.dados.lancamentos}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                cartoes={base.dados.cartoes}
                ano={ano}
                mes={mes}
                nomeMes={nomeMes}
                aoNovo={novoLancamento}
                aoEditar={abrirEdicao}
                aoPagar={setParaPagar}
                aoVerTodos={() => setAba("lancamentos")}
                metas={metas.pronto ? metas.dados : null}
                aoVerMetas={() => setAba("metas")}
                aoPagarFatura={pagarFaturaDoResumo}
                aoVerFatura={verFatura}
                comOrcamento={avancado}
              />
            ))}
          {aba === "lancamentos" &&
            (!doMes.pronto || !base.pronto ? (
              <MoldeLista parado={!!erro} />
            ) : avancado ? (
              <TabelaLancamentos
                lancamentos={doMes.dados.lancamentos}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                cartoes={base.dados.cartoes}
                mes={ref}
                aoNovo={novoLancamento}
                aoEditar={abrirEdicao}
                aoMudar={() => {
                  mudouLancamentos();
                  metas.recarregar();
                }}
              />
            ) : (
              <AbaLancamentos
                lancamentos={doMes.dados.lancamentos}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                cartoes={base.dados.cartoes}
                aoNovo={novoLancamento}
                aoEditar={abrirEdicao}
                aoApagar={setParaApagar}
                aoPagar={setParaPagar}
              />
            ))}
          {aba === "recorrentes" &&
            (!base.pronto ? (
              <MoldeLista parado={!!erro} />
            ) : (
              <AbaRecorrentes
                key={editarRecorrente ?? 0}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                cartoes={base.dados.cartoes}
                versao={versao}
                editar={editarRecorrente}
                aoMudar={() => doMes.recarregar()}
              />
            ))}
          {aba === "cartoes" &&
            (!base.pronto ? (
              <MoldeLista parado={!!erro} />
            ) : (
              <AbaCartoes
                key={focoCartao?.n ?? 0}
                cartoes={base.dados.cartoes}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                versao={versao}
                inicial={focoCartao}
                aoMudar={() => {
                  base.recarregar();
                  doMes.recarregar();
                }}
                aoEditar={abrirEdicao}
                aoApagar={setParaApagar}
              />
            ))}
          {aba === "metas" &&
            (!metas.pronto || !base.pronto ? (
              <MoldeLista parado={!!erro} />
            ) : (
              <AbaMetas metas={metas.dados} contas={base.dados.contas} aoMudar={recarregar} />
            ))}
          {aba === "orcamento" && <AbaOrcamento mes={ref} versao={versao} aoMudar={() => doMes.recarregar()} />}
          {aba === "relatorios" && (
            <Suspense fallback={<MoldeLista />}>
              <AbaRelatorios mes={ref} versao={versao} categorias={base.dados.categorias} />
            </Suspense>
          )}
          {aba === "ajustes" &&
            (!base.pronto ? (
              <MoldeLista parado={!!erro} />
            ) : (
              <AbaAjustes
                contas={base.dados.contas}
                saldos={doMes.dados.resumo.contas}
                categorias={base.dados.categorias}
                contaNova={contaNova}
                aoFecharContaNova={() => setContaNova(false)}
                aoMudar={recarregar}
              />
            ))}
        </>
      )}

      {form.aberto && (
        <LancamentoForm
          key={form.l?.id ?? "novo"}
          lancamento={form.l}
          contas={base.dados.contas}
          categorias={base.dados.categorias}
          cartoes={base.dados.cartoes}
          compra={form.compra}
          aoFechar={() => setForm({ aberto: false, l: null })}
          aoSalvar={salvarLancamento}
          aoApagar={() => {
            setParaApagar(form.l);
            setForm({ aberto: false, l: null });
          }}
          aoVerRecorrente={(id) => {
            setForm({ aberto: false, l: null });
            setEditarRecorrente(id);
            setAba("recorrentes");
          }}
        />
      )}
      {ligado && (
        <LancamentoLigado
          l={ligado}
          contas={base.dados.contas}
          categorias={base.dados.categorias}
          cartoes={base.dados.cartoes}
          metas={metas.dados}
          aoFechar={() => setLigado(null)}
          aoApagar={() => {
            setParaApagar(ligado);
            setLigado(null);
          }}
          aoVerFatura={() => {
            if (ligado.cartao_id) abrirFatura(ligado.cartao_id, ligado.fatura_mes);
            setLigado(null);
          }}
          aoVerMetas={() => {
            setAba("metas");
            setLigado(null);
          }}
        />
      )}
      {pagarFatura && (
        <PagarFaturaForm
          fatura={pagarFatura}
          contas={base.dados.contas}
          aoFechar={() => setPagarFatura(null)}
          aoMudar={mudouLancamentos}
        />
      )}
      {paraPagar && (
        <PagarForm key={paraPagar.id} l={paraPagar} aoFechar={() => setParaPagar(null)} aoConfirmar={confirmarPagamento} />
      )}
      <Confirmar
        aberto={!!paraApagar}
        titulo={paraApagar?.parcela_total ? "Apagar compra parcelada?" : paraApagar?.meta_id ? "Apagar movimento da meta?" : paraApagar?.tipo === "pagamento_fatura" ? "Apagar pagamento?" : "Apagar lançamento?"}
        texto={
          !paraApagar
            ? undefined
            : paraApagar.parcela_total
              ? `As ${paraApagar.parcela_total} parcelas de "${paraApagar.descricao}" saem de todas as faturas.`
              : paraApagar.meta_id
                ? "Ele sai também da meta, e o dinheiro volta para a conta de onde saiu."
              : paraApagar.tipo === "pagamento_fatura"
                ? "A fatura volta a ficar em aberto nesse valor, e o dinheiro volta para a conta."
                : paraApagar.recorrente_id
                  ? `Sai só este lançamento de "${paraApagar.descricao}". Ele continua se repetindo nos outros meses.`
                  : `"${paraApagar.descricao}" sai do histórico e o saldo da conta é recalculado.`
        }
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagarLancamento(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}

function PagarForm({
  l,
  aoFechar,
  aoConfirmar,
}: {
  l: Lancamento;
  aoFechar: () => void;
  aoConfirmar: (valor: number, data: string) => Promise<void>;
}) {
  const [valor, setValor] = useState(valorParaCampo(l.valor));
  const [data, setData] = useState(hojeISO());
  const [salvando, setSalvando] = useState(false);
  const recebendo = l.tipo === "entrada";

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = lerValor(valor);
    if (!(v > 0) || salvando) return;
    setSalvando(true);
    await aoConfirmar(v, data);
    setSalvando(false);
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={recebendo ? `Recebi "${l.descricao}"` : `Paguei "${l.descricao}"`} largura="max-w-sm">
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo={recebendo ? "Valor recebido" : "Valor pago"}>
            <input autoFocus inputMode="decimal" className="field tabular" value={valor} onChange={(e) => setValor(e.target.value)} />
          </Campo>
          <Campo rotulo="Data">
            <input type="date" className="field" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
          </Campo>
        </div>
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            Confirmar
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
