import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal, Confirmar, Esqueleto, AvisoErro } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import { useCarregar } from "../../../lib/hooks";
import { dataCurta, dinheiro } from "../../../lib/format";
import type { Conta, Meta, MovimentoMeta } from "../../../lib/financas";

export function HistoricoMeta({
  meta,
  contas,
  aoFechar,
  aoMudar,
}: {
  meta: Meta;
  contas: Conta[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [paraApagar, setParaApagar] = useState<MovimentoMeta | null>(null);
  const movimentos = useCarregar(
    () => api<MovimentoMeta[]>(`/api/financas/metas/${meta.id}/movimentos`),
    [meta.id],
    [] as MovimentoMeta[],
  );

  const nomeConta = (id: number | null) => contas.find((c) => c.id === id)?.nome;

  const apagar = async (m: MovimentoMeta) => {
    try {
      await api(`/api/financas/movimentos-meta/${m.id}`, { method: "DELETE" });
      toast("Movimento apagado.");
      movimentos.recarregar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <Modal aberto={!paraApagar} aoFechar={aoFechar} titulo={`Histórico de "${meta.titulo}"`}>
        {movimentos.erro && <AvisoErro texto={movimentos.erro} aoTentar={movimentos.recarregar} />}
        {movimentos.carregando ? (
          <div className="space-y-2">
            <Esqueleto className="h-10" />
            <Esqueleto className="h-10" />
          </div>
        ) : movimentos.dados.length === 0 ? (
          <p className="text-sm text-ink-3 py-6 text-center">Nada guardado ainda.</p>
        ) : (
          <ul className="divide-y divide-line">
            {movimentos.dados.map((m) => {
              const guardou = m.valor > 0;
              const conta = nomeConta(m.conta_id);
              return (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-14 shrink-0 text-xs text-ink-3 tabular">{dataCurta(m.data)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{guardou ? "Guardou" : "Retirou"}</p>
                    <p className="text-xs text-ink-3 truncate">
                      {m.lancamento_id && conta ? (guardou ? `Saiu de ${conta}` : `Voltou para ${conta}`) : "Sem mexer nas contas"}
                    </p>
                  </div>
                  <span className={`tabular font-semibold ${guardou ? "text-good" : "text-ink"}`}>
                    {guardou ? "+ " : "− "}
                    {dinheiro(Math.abs(m.valor))}
                  </span>
                  <button
                    onClick={() => setParaApagar(m)}
                    aria-label={`Apagar movimento de ${dinheiro(Math.abs(m.valor))}`}
                    className="grid place-items-center w-11 h-11 mouse:w-8 mouse:h-8 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar movimento?"
        texto={
          paraApagar?.lancamento_id
            ? "A transferência entre contas ligada a ele também é apagada, e os saldos voltam ao que eram."
            : "O valor sai do histórico da meta."
        }
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}
