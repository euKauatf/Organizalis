import { useState } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { Painel, Vazio, Botao, Modal, Campo, Confirmar, Progresso } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import type { GastoFixo } from "../../lib/types";
import { dinheiro, inicioDoDia, lerData, mesReferencia, relativo } from "../../lib/format";

export function AbaContas({
  gastos,
  ano,
  mes,
  aoMudar,
}: {
  gastos: GastoFixo[];
  ano: number;
  mes: number;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [novo, setNovo] = useState(false);
  const [paraApagar, setParaApagar] = useState<GastoFixo | null>(null);
  const [copiando, setCopiando] = useState(false);
  const diaPadrao = `${mesReferencia(ano, mes)}-10`;
  const [f, setF] = useState({ descricao: "", valor_estimado: "", data_vencimento: diaPadrao });

  const previsto = gastos.reduce((s, g) => s + Number(g.valor_estimado), 0);
  const pago = gastos.reduce((s, g) => s + Number(g.valor_pago), 0);
  const hoje = inicioDoDia();
  const ordenados = [...gastos].sort(
    (a, b) => Number(a.pago) - Number(b.pago) || a.data_vencimento.localeCompare(b.data_vencimento),
  );

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/gastos_fixos", {
        method: "POST",
        body: {
          descricao: f.descricao.trim(),
          valor_estimado: parseFloat(f.valor_estimado.replace(",", ".")),
          data_vencimento: f.data_vencimento,
          mes_referencia: mesReferencia(ano, mes),
        },
      });
      toast("Conta adicionada.");
      setNovo(false);
      setF({ descricao: "", valor_estimado: "", data_vencimento: diaPadrao });
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const alternar = async (g: GastoFixo) => {
    try {
      await api(`/api/gastos_fixos/${g.id}/pagar`, {
        method: "PUT",
        body: { pago: !g.pago, valor_pago: g.pago ? 0 : Number(g.valor_estimado) },
      });
      toast(g.pago ? "Conta marcada como não paga." : "Conta paga e lançada como saída.");
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const apagar = async (g: GastoFixo) => {
    try {
      await api(`/api/gastos_fixos/${g.id}`, { method: "DELETE" });
      toast("Conta apagada.");
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const copiarMesAnterior = async () => {
    const mAnt = mes === 1 ? 12 : mes - 1;
    const aAnt = mes === 1 ? ano - 1 : ano;
    setCopiando(true);
    try {
      const anteriores = await api<GastoFixo[]>(`/api/gastos_fixos?mes_referencia=${mesReferencia(aAnt, mAnt)}`);
      if (anteriores.length === 0) {
        toast("O mês anterior também não tem contas fixas.", "erro");
        return;
      }
      const ultimoDia = new Date(ano, mes, 0).getDate();
      for (const g of anteriores) {
        const dia = Math.min(lerData(g.data_vencimento).getDate(), ultimoDia);
        await api("/api/gastos_fixos", {
          method: "POST",
          body: {
            descricao: g.descricao,
            valor_estimado: Number(g.valor_estimado),
            data_vencimento: `${mesReferencia(ano, mes)}-${String(dia).padStart(2, "0")}`,
            mes_referencia: mesReferencia(ano, mes),
          },
        });
      }
      toast(`${anteriores.length} contas copiadas do mês anterior.`);
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    } finally {
      setCopiando(false);
    }
  };

  return (
    <div className="space-y-6">
      <Painel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-ink-2">Pago até agora</p>
            <p className="font-display text-3xl font-bold tracking-tight tabular">
              {dinheiro(pago)} <span className="text-ink-3 text-xl font-semibold">de {dinheiro(previsto)}</span>
            </p>
          </div>
          <div className="flex gap-2">
            {gastos.length === 0 && (
              <Botao variante="secundario" onClick={copiarMesAnterior} carregando={copiando}>
                <Copy size={16} /> Copiar do mês anterior
              </Botao>
            )}
            <Botao onClick={() => setNovo(true)}>
              <Plus size={17} /> Nova conta
            </Botao>
          </div>
        </div>
        {previsto > 0 && (
          <div className="mt-4">
            <Progresso valor={(pago / previsto) * 100} cor="bg-good" />
          </div>
        )}
      </Painel>

      <Painel className="p-4 sm:p-6">
        {gastos.length === 0 ? (
          <Vazio
            titulo="Nenhuma conta fixa neste mês"
            texto="Aluguel, internet, faculdade: cadastre uma vez e copie para os próximos meses."
          />
        ) : (
          <ul className="divide-y divide-line">
            {ordenados.map((g) => {
              const vencida = !g.pago && lerData(g.data_vencimento) < hoje;
              return (
                <li key={g.id} className="group flex items-center gap-3 py-3">
                  <button
                    role="checkbox"
                    aria-checked={g.pago}
                    aria-label={g.pago ? `Marcar ${g.descricao} como não paga` : `Marcar ${g.descricao} como paga`}
                    onClick={() => alternar(g)}
                    className={`shrink-0 w-6 h-6 rounded-md border-2 grid place-items-center transition-colors ${
                      g.pago ? "bg-good border-good text-white" : "border-ink-3/60 hover:border-good hover:bg-good-soft"
                    }`}
                  >
                    {g.pago && <Check size={14} strokeWidth={3} />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium truncate ${g.pago ? "text-ink-3 line-through" : ""}`}>{g.descricao}</p>
                    <p className={`text-xs ${vencida ? "text-bad font-semibold" : "text-ink-3"}`}>
                      {g.pago
                        ? `Paga, ${dinheiro(g.valor_pago)}`
                        : `${vencida ? "Venceu" : "Vence"} ${relativo(g.data_vencimento)}, dia ${lerData(g.data_vencimento).getDate()}`}
                    </p>
                  </div>
                  <span className={`tabular font-semibold ${g.pago ? "text-ink-3" : ""}`}>{dinheiro(g.valor_estimado)}</span>
                  <button
                    onClick={() => setParaApagar(g)}
                    aria-label={`Apagar ${g.descricao}`}
                    className="p-1.5 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Painel>
      <p className="text-xs text-ink-3">
        Marcar uma conta como paga lança uma saída com o valor dela na data de hoje.
      </p>

      <Modal aberto={novo} aoFechar={() => setNovo(false)} titulo="Nova conta fixa">
        <form onSubmit={salvar} className="space-y-4">
          <Campo rotulo="Conta">
            <input required autoFocus className="field" placeholder="Internet" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor (R$)">
              <input required inputMode="decimal" className="field tabular" placeholder="0,00" value={f.valor_estimado} onChange={(e) => setF({ ...f, valor_estimado: e.target.value })} />
            </Campo>
            <Campo rotulo="Vencimento">
              <input required type="date" className="field" value={f.data_vencimento} onChange={(e) => setF({ ...f, data_vencimento: e.target.value })} />
            </Campo>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Botao type="button" variante="secundario" onClick={() => setNovo(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Adicionar conta</Botao>
          </div>
        </form>
      </Modal>

      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar conta fixa?"
        texto={paraApagar ? `"${paraApagar.descricao}" sai deste mês. Lançamentos já feitos continuam.` : undefined}
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </div>
  );
}
