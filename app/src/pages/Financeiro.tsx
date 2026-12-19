import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { CabecalhoPagina, Abas, Botao, BotaoIcone, AvisoErro, Confirmar, Esqueleto } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { AbaMes } from "../components/financeiro/AbaMes";
import { AbaContas } from "../components/financeiro/AbaContas";
import { AbaMetas } from "../components/financeiro/AbaMetas";
import { AbaRegras } from "../components/financeiro/AbaRegras";
import { TransacaoForm, type DadosTransacao } from "../components/financeiro/TransacaoForm";
import { api, mensagemDeErro } from "../lib/api";
import { useCarregar } from "../lib/hooks";
import { capitalizar, mesReferencia, MESES } from "../lib/format";
import type { GastoFixo, Meta, RegraDinheiro, ResumoMensal, Transacao } from "../lib/types";

type Aba = "mes" | "contas" | "metas" | "regras";

const RESUMO_VAZIO: ResumoMensal = {
  salario_mes: 0,
  salario_investido: 0,
  reserva_meta: 0,
  reserva_emergencial: 0,
};

export function Financeiro() {
  const toast = useToast();
  const agora = new Date();
  const [ano, setAno] = useState(agora.getFullYear());
  const [mes, setMes] = useState(agora.getMonth() + 1);
  const [aba, setAba] = useState<Aba>("mes");
  const [form, setForm] = useState<{ aberto: boolean; t: Transacao | null }>({ aberto: false, t: null });
  const [paraApagar, setParaApagar] = useState<Transacao | null>(null);

  const ref = mesReferencia(ano, mes);
  const mesAnt = mes === 1 ? 12 : mes - 1;
  const anoAnt = mes === 1 ? ano - 1 : ano;

  const doMes = useCarregar(
    async () => {
      const [transacoes, anteriores, gastos, resumo] = await Promise.all([
        api<Transacao[]>(`/api/transacoes?ano=${ano}&mes=${mes}`),
        api<Transacao[]>(`/api/transacoes?ano=${anoAnt}&mes=${mesAnt}`),
        api<GastoFixo[]>(`/api/gastos_fixos?mes_referencia=${ref}`),
        api<ResumoMensal>(`/api/resumo/${ref}`),
      ]);
      const soma = (l: Transacao[], tipo: string) =>
        l.filter((t) => t.tipo === tipo).reduce((s, t) => s + Number(t.valor), 0);
      return {
        transacoes,
        gastos,
        resumo: { ...RESUMO_VAZIO, ...resumo },
        anterior: { entradas: soma(anteriores, "entrada"), saidas: soma(anteriores, "saida") },
      };
    },
    [ano, mes],
    { transacoes: [] as Transacao[], gastos: [] as GastoFixo[], resumo: RESUMO_VAZIO, anterior: { entradas: 0, saidas: 0 } },
  );

  const metas = useCarregar(() => api<Meta[]>("/api/metas"), [], [] as Meta[]);
  const regras = useCarregar(() => api<RegraDinheiro[]>("/api/regras"), [], [] as RegraDinheiro[]);

  const mudarMes = (delta: number) => {
    const d = new Date(ano, mes - 1 + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth() + 1);
  };

  const salvarTransacao = async (d: DadosTransacao) => {
    try {
      if (form.t) {
        await api(`/api/transacoes/${form.t.id}`, { method: "PUT", body: d });
        toast("Lançamento atualizado.");
      } else {
        await api("/api/transacoes", { method: "POST", body: d });
        toast(d.tipo === "entrada" ? "Entrada registrada." : "Saída registrada.");
      }
      setForm({ aberto: false, t: null });
      doMes.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const apagarTransacao = async (t: Transacao) => {
    try {
      await api(`/api/transacoes/${t.id}`, { method: "DELETE" });
      toast("Lançamento apagado.");
      doMes.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const salvarResumo = async (r: ResumoMensal) => {
    try {
      await api(`/api/resumo/${ref}`, { method: "PUT", body: r });
      doMes.setDados((d) => ({ ...d, resumo: r }));
      toast("Valores guardados atualizados.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const entradas = doMes.dados.transacoes
    .filter((t) => t.tipo === "entrada")
    .reduce((s, t) => s + Number(t.valor), 0);
  const categoriasUsadas = [...new Set(doMes.dados.transacoes.map((t) => t.categoria))];
  const usaMes = aba === "mes" || aba === "contas" || aba === "regras";

  return (
    <>
      <CabecalhoPagina
        titulo="Finanças"
        subtitulo="O que entrou, o que saiu e para onde vai o resto."
        acoes={
          <>
            {usaMes && (
              <div className="flex items-center gap-1 bg-surface border border-line rounded-xl p-1">
                <BotaoIcone rotulo="Mês anterior" onClick={() => mudarMes(-1)}>
                  <ChevronLeft size={18} />
                </BotaoIcone>
                <span className="min-w-[128px] text-center font-semibold text-sm tabular">
                  {capitalizar(MESES[mes - 1])} {ano}
                </span>
                <BotaoIcone rotulo="Próximo mês" onClick={() => mudarMes(1)}>
                  <ChevronRight size={18} />
                </BotaoIcone>
              </div>
            )}
            <Botao onClick={() => setForm({ aberto: true, t: null })}>
              <Plus size={18} /> Lançamento
            </Botao>
          </>
        }
      />

      <div className="mb-6">
        <Abas<Aba>
          atual={aba}
          aoMudar={setAba}
          abas={[
            { id: "mes", rotulo: "Mês" },
            { id: "contas", rotulo: "Contas fixas" },
            { id: "metas", rotulo: "Metas" },
            { id: "regras", rotulo: "Regras" },
          ]}
        />
      </div>

      {doMes.erro && usaMes && (
        <div className="mb-6">
          <AvisoErro texto={doMes.erro} aoTentar={doMes.recarregar} />
        </div>
      )}

      {aba === "mes" &&
        (doMes.carregando ? (
          <div className="space-y-4">
            <Esqueleto className="h-32" />
            <Esqueleto className="h-72" />
          </div>
        ) : (
          <AbaMes
            transacoes={doMes.dados.transacoes}
            anterior={doMes.dados.anterior}
            resumo={doMes.dados.resumo}
            aoNova={() => setForm({ aberto: true, t: null })}
            aoEditar={(t) => setForm({ aberto: true, t })}
            aoApagar={setParaApagar}
            aoSalvarResumo={salvarResumo}
          />
        ))}
      {aba === "contas" && <AbaContas gastos={doMes.dados.gastos} ano={ano} mes={mes} aoMudar={doMes.recarregar} />}
      {aba === "metas" && (
        <>
          {metas.erro && <AvisoErro texto={metas.erro} aoTentar={metas.recarregar} />}
          <AbaMetas
            metas={metas.dados}
            aoMudar={() => {
              metas.recarregar();
              doMes.recarregar();
            }}
          />
        </>
      )}
      {aba === "regras" && <AbaRegras regras={regras.dados} entradas={entradas} aoMudar={regras.recarregar} />}

      <TransacaoForm
        aberto={form.aberto}
        transacao={form.t}
        categoriasUsadas={categoriasUsadas}
        aoFechar={() => setForm({ aberto: false, t: null })}
        aoSalvar={salvarTransacao}
      />
      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar lançamento?"
        texto={paraApagar ? `"${paraApagar.descricao}" sai do histórico do mês.` : undefined}
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagarTransacao(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}
