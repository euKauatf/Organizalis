import { useState, type FormEvent } from "react";
import { Botao, Campo, Modal, RodapeModal } from "../ui";
import { useToast } from "../ui/Toast";
import { api, ApiError, mensagemDeErro } from "../../lib/api";
import { lerValor, valorParaCampo, type Lancamento } from "../../lib/financas";
import { hojeISO } from "../../lib/format";

export const EVENTO_FINANCAS = "organizalis:financas";

export function PagarConta({
  conta,
  aoFechar,
  aoMudar,
}: {
  conta: Lancamento;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [valor, setValor] = useState(valorParaCampo(conta.valor));
  const [data, setData] = useState(hojeISO());
  const [salvando, setSalvando] = useState(false);
  const pago = lerValor(valor);
  const hoje = hojeISO();
  const pode = pago > 0 && data <= hoje;

  const gravar = (body: { pago: boolean; valor: number; data: string }) =>
    api(`/api/financas/lancamentos/${conta.id}/pagar`, { method: "PUT", body });

  const desfazer = async () => {
    try {
      await gravar({ pago: conta.pago, valor: conta.valor, data: conta.data.slice(0, 10) });
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    window.dispatchEvent(new Event(EVENTO_FINANCAS));
  };

  const confirmar = async (e: FormEvent) => {
    e.preventDefault();
    if (!pode || salvando) return;
    setSalvando(true);
    try {
      await gravar({ pago: true, valor: pago, data });
      toast(`"${conta.descricao}" marcada como paga.`, "sucesso", { rotulo: "Desfazer", aoClicar: desfazer });
      aoMudar();
      aoFechar();
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      setSalvando(false);
      if (erro instanceof ApiError && erro.status === 404) {
        aoMudar();
        aoFechar();
      }
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Paguei "${conta.descricao}"`} largura="max-w-sm">
      <form onSubmit={confirmar}>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor pago">
            <input
              autoFocus
              inputMode="decimal"
              className="field tabular"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </Campo>
          <Campo rotulo="Data">
            <input
              type="date"
              max={hoje}
              className="field"
              value={data}
              onChange={(e) => e.target.value && setData(e.target.value)}
            />
          </Campo>
        </div>
        <RodapeModal>
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando} disabled={!pode}>
            Confirmar
          </Botao>
        </RodapeModal>
      </form>
    </Modal>
  );
}
