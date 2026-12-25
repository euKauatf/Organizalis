import { useState } from "react";
import { Botao, Campo, RodapeModal } from "../ui";
import { hojeISO } from "../../lib/format";
import { lerValor, valorParaCampo, type Conta, type Lancamento } from "../../lib/financas";
import { SeletorConta } from "./CamposLancamento";
import { JanelaForm } from "./JanelaForm";

export interface Pagamento {
  valor: number;
  data: string;
  conta_id?: number;
}

export function PagarForm({
  l,
  contas,
  aoFechar,
  aoConfirmar,
}: {
  l: Lancamento;
  contas: Conta[];
  aoFechar: () => void;
  aoConfirmar: (p: Pagamento) => Promise<void>;
}) {
  const [valor, setValor] = useState(valorParaCampo(l.valor));
  const [data, setData] = useState(hojeISO());
  const [contaId, setContaId] = useState(l.conta_id);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const recebendo = l.tipo === "entrada";
  const transferencia = l.tipo === "transferencia";

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    if (data > hojeISO()) return setErro("A data não pode ser depois de hoje.");
    if (!transferencia && !contaId) return setErro("Escolha a conta.");
    setErro(null);
    setSalvando(true);
    await aoConfirmar({ valor: v, data, ...(!transferencia && contaId ? { conta_id: contaId } : {}) });
    setSalvando(false);
  };

  return (
    <JanelaForm aberto aoFechar={aoFechar} titulo={recebendo ? `Recebi "${l.descricao}"` : `Paguei "${l.descricao}"`} largura="max-w-sm">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo={recebendo ? "Valor recebido" : "Valor pago"}>
            <input autoFocus inputMode="decimal" className="field tabular" value={valor} onChange={(e) => setValor(e.target.value)} />
          </Campo>
          <Campo rotulo="Data">
            <input type="date" max={hojeISO()} className="field" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
          </Campo>
        </div>
        {!transferencia && (
          <Campo rotulo={recebendo ? "Entrou em" : "Saiu de"}>
            <SeletorConta contas={contas.filter((c) => !c.arquivada || c.id === l.conta_id)} valor={contaId} aoMudar={setContaId} />
          </Campo>
        )}
        {erro && (
          <p role="alert" className="text-sm font-medium text-bad">
            {erro}
          </p>
        )}
        <RodapeModal>
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            Confirmar
          </Botao>
        </RodapeModal>
      </form>
    </JanelaForm>
  );
}
