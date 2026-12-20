import { lazy, Suspense, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Wallet } from "lucide-react";
import { CabecalhoPagina, Abas, Botao, BotaoIcone, AvisoErro, Confirmar, Esqueleto, Modal, Campo, Painel } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { PainelMes } from "../components/financeiro/PainelMes";
import { AbaLancamentos } from "../components/financeiro/AbaLancamentos";
import { AbaAjustes } from "../components/financeiro/AbaAjustes";
import { AbaMetas } from "../components/financeiro/metas/AbaMetas";
import { AbaCartoes } from "../components/financeiro/cartoes/AbaCartoes";
import { PagarFaturaForm, type FaturaParaPagar } from "../components/financeiro/cartoes/PagarFaturaForm";
import { LancamentoForm } from "../components/financeiro/LancamentoForm";
import { AbaOrcamento } from "../components/financeiro/avancado/AbaOrcamento";
import { TabelaLancamentos } from "../components/financeiro/avancado/TabelaLancamentos";
import { useSalvo } from "../lib/armazenamento";
import { api, mensagemDeErro } from "../lib/api";
import { useCarregar } from "../lib/hooks";
import { capitalizar, hojeISO, mesReferencia, MESES } from "../lib/format";
import {
  lerValor,
  valorParaCampo,
  type Cartao,
  type CategoriaFin,
  type Compra,
  type Conta,
  type Lancamento,
  type LancamentoDados,
  type Meta,
  MODO_FINANCAS_CHAVE,
  type ModoFinancas,
  type ResumoCartao,
  type ResumoFinancas,
} from "../lib/financas";

type Aba = "geral" | "lancamentos" | "cartoes" | "metas" | "orcamento" | "relatorios" | "ajustes";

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
  anterior: { entrou: 0, saiu: 0 },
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
  const [versao, setVersao] = useState(0);
  const [focoCartao, setFocoCartao] = useState<{ id: number; mes: string | null; n: number } | null>(null);
  const [pagarFatura, setPagarFatura] = useState<FaturaParaPagar | null>(null);
  const [paraApagar, setParaApagar] = useState<Lancamento | null>(null);
  const [paraPagar, setParaPagar] = useState<Lancamento | null>(null);
  const [contaNova, setContaNova] = useState(false);

  const ref = mesReferencia(ano, mes);
  const nomeMes = MESES[mes - 1];

  const metas = useCarregar(() => api<Meta[]>("/api/financas/metas"), [], [] as Meta[]);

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
  );

  const doMes = useCarregar(
    async () => {
      const [resumo, lancamentos] = await Promise.all([
        api<ResumoFinancas>(`/api/financas/resumo?mes=${ref}`),
        api<Lancamento[]>(`/api/financas/lancamentos?mes=${ref}`),
      ]);
      return { resumo, lancamentos };
    },
    [ref],
    { resumo: RESUMO_VAZIO, lancamentos: [] as Lancamento[] },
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

  const abrirEdicao = async (l: Lancamento) => {
    if (l.tipo === "saida" && l.cartao_id) {
      try {
        const compra = await api<Compra>(`/api/financas/lancamentos/${l.id}/compra`);
        setForm({ aberto: true, l, compra });
      } catch (e) {
        toast(mensagemDeErro(e), "erro");
      }
      return;
    }
    setForm({ aberto: true, l });
  };

  const pagarFaturaDoResumo = (c: ResumoCartao) => {
    if (c.atrasado > 0.004) {
      setFocoCartao((f) => ({ id: c.id, mes: null, n: (f?.n ?? 0) + 1 }));
      setAba("cartoes");
      return;
    }
    setPagarFatura({ cartaoId: c.id, nome: c.nome, mes: c.fatura.mes, restante: c.fatura.restante, contaPadrao: c.conta_pagamento_id });
  };

  const mudarMes = (delta: number) => {
    const d = new Date(ano, mes - 1 + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth() + 1);
  };

  const semContas = !base.carregando && !base.erro && base.dados.contas.length === 0;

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
        toast("Lançamento atualizado.");
      } else {
        await api("/api/financas/lancamentos", { method: "POST", body: d });
        toast(
          d.cartao_id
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
      toast(mensagemDeErro(e), "erro");
      return false;
    }
  };

  const apagarLancamento = async (l: Lancamento) => {
    try {
      await api(`/api/financas/lancamentos/${l.id}`, { method: "DELETE" });
      toast(l.parcela_total ? "Compra apagada." : l.tipo === "pagamento_fatura" ? "Pagamento apagado." : "Lançamento apagado.");
      mudouLancamentos();
      if (l.meta_id) metas.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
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
      toast(mensagemDeErro(e), "erro");
    }
  };

  const erro = base.erro ?? doMes.erro ?? metas.erro;

  return (
    <>
      <CabecalhoPagina
        titulo="Finanças"
        subtitulo="Quanto você tem, o que entrou, o que saiu e o que ainda vem."
        acoes={
          <>
            {ABAS_COM_MES.includes(aba) && (
              <div className="flex items-center gap-1 bg-surface border border-line rounded-xl p-1">
                <BotaoIcone rotulo="Mês anterior" onClick={() => mudarMes(-1)}>
                  <ChevronLeft size={18} />
                </BotaoIcone>
                <span className="min-w-[128px] text-center font-semibold text-sm tabular" aria-live="polite">
                  {capitalizar(nomeMes)} {ano}
                </span>
                <BotaoIcone rotulo="Próximo mês" onClick={() => mudarMes(1)}>
                  <ChevronRight size={18} />
                </BotaoIcone>
              </div>
            )}
            <Botao onClick={novoLancamento}>
              <Plus size={18} /> Lançamento
            </Botao>
          </>
        }
      />

      <div className="mb-6 flex flex-col-reverse lg:flex-row lg:items-center justify-between gap-3">
        <Abas<Aba>
          atual={aba}
          aoMudar={setAba}
          abas={[
            { id: "geral", rotulo: "Visão geral" },
            { id: "lancamentos", rotulo: "Lançamentos" },
            { id: "cartoes", rotulo: "Cartões" },
            { id: "metas", rotulo: "Metas" },
            ...(avancado
              ? [
                  { id: "orcamento" as const, rotulo: "Orçamento" },
                  { id: "relatorios" as const, rotulo: "Relatórios" },
                ]
              : []),
            { id: "ajustes", rotulo: "Contas e categorias" },
          ]}
        />
        <div role="radiogroup" aria-label="Modo" className="flex items-center gap-1 p-1 rounded-xl border border-line w-fit shrink-0 self-end lg:self-auto">
          {(
            [
              ["basico", "Básico"],
              ["avancado", "Avançado"],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              role="radio"
              aria-checked={modo === id}
              onClick={() => setModo(id)}
              className={`min-h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                modo === id ? "bg-accent-soft text-accent-text" : "text-ink-3 hover:text-ink"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {erro && (
        <div className="mb-6">
          <AvisoErro texto={erro} aoTentar={recarregar} />
        </div>
      )}

      {semContas && (aba === "geral" || aba === "lancamentos") ? (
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
            (doMes.carregando || base.carregando ? (
              <div className="space-y-6">
                <div className="grid gap-6 xl:grid-cols-[5fr_7fr]">
                  <Esqueleto className="h-56 rounded-2xl" />
                  <Esqueleto className="h-56 rounded-2xl" />
                </div>
                <Esqueleto className="h-72 rounded-2xl" />
              </div>
            ) : (
              <PainelMes
                resumo={doMes.dados.resumo}
                lancamentos={doMes.dados.lancamentos}
                contas={base.dados.contas}
                categorias={base.dados.categorias}
                cartoes={base.dados.cartoes}
                nomeMes={nomeMes}
                aoNovo={novoLancamento}
                aoEditar={abrirEdicao}
                aoApagar={setParaApagar}
                aoPagar={setParaPagar}
                aoVerTodos={() => setAba("lancamentos")}
                metas={metas.dados}
                aoVerMetas={() => setAba("metas")}
                aoPagarFatura={pagarFaturaDoResumo}
                comOrcamento={avancado}
              />
            ))}
          {aba === "lancamentos" &&
            (doMes.carregando ? (
              <Esqueleto className="h-96 rounded-2xl" />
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
          {aba === "cartoes" &&
            (base.carregando ? (
              <Esqueleto className="h-72 rounded-2xl" />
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
            (metas.carregando || base.carregando ? (
              <Esqueleto className="h-72 rounded-2xl" />
            ) : (
              <AbaMetas metas={metas.dados} contas={base.dados.contas} aoMudar={recarregar} />
            ))}
          {aba === "orcamento" && <AbaOrcamento mes={ref} versao={versao} aoMudar={() => doMes.recarregar()} />}
          {aba === "relatorios" && (
            <Suspense fallback={<Esqueleto className="h-96 rounded-2xl" />}>
              <AbaRelatorios mes={ref} versao={versao} categorias={base.dados.categorias} />
            </Suspense>
          )}
          {aba === "ajustes" && (
            <AbaAjustes
              contas={base.dados.contas}
              saldos={doMes.dados.resumo.contas}
              categorias={base.dados.categorias}
              contaNova={contaNova}
              aoFecharContaNova={() => setContaNova(false)}
              aoMudar={recarregar}
            />
          )}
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
        titulo={paraApagar?.parcela_total ? "Apagar compra parcelada?" : paraApagar?.tipo === "pagamento_fatura" ? "Apagar pagamento?" : "Apagar lançamento?"}
        texto={
          !paraApagar
            ? undefined
            : paraApagar.parcela_total
              ? `As ${paraApagar.parcela_total} parcelas de "${paraApagar.descricao}" saem de todas as faturas.`
              : paraApagar.tipo === "pagamento_fatura"
                ? "A fatura volta a ficar em aberto nesse valor, e o dinheiro volta para a conta."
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
