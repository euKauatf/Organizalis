import { useState } from "react";
import { Campo, Botao, RodapeModal } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import { dinheiro, hojeISO } from "../../../lib/format";
import { lerValor, rotuloMes, valorParaCampo, type Conta } from "../../../lib/financas";
import { JanelaForm } from "../JanelaForm";

export interface FaturaParaPagar {
  cartaoId: number;
  nome: string;
  mes: string;
  restante: number;
  contaPadrao: number | null;
}

export function PagarFaturaForm({
  fatura,
  contas,
  aoFechar,
  aoMudar,
}: {
  fatura: FaturaParaPagar;
  contas: Conta[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const ativas = contas.filter((c) => !c.arquivada);
  const [valor, setValor] = useState(valorParaCampo(fatura.restante));
  const [data, setData] = useState(hojeISO());
  const [contaId, setContaId] = useState<number | null>(
    ativas.some((c) => c.id === fatura.contaPadrao) ? fatura.contaPadrao : (ativas[0]?.id ?? null),
  );
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    if (v > fatura.restante + 0.004) return setErro(`Falta pagar só ${dinheiro(fatura.restante)} nessa fatura.`);
    if (!contaId) return setErro("Escolha de qual conta sai o pagamento.");
    setSalvando(true);
    try {
      await api(`/api/financas/cartoes/${fatura.cartaoId}/fatura/pagar`, {
        method: "POST",
        body: { mes: fatura.mes, valor: v, data, conta_id: contaId },
      });
      toast(v < fatura.restante - 0.004 ? `Pagou ${dinheiro(v)} da fatura.` : "Fatura paga.");
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <JanelaForm aberto aoFechar={aoFechar} titulo={`Pagar fatura ${fatura.nome} de ${rotuloMes(fatura.mes)}`} largura="max-w-md">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Campo rotulo="Valor">
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 font-semibold">R$</span>
              <input
                autoFocus
                inputMode="decimal"
                className="field h-12 !pl-11 tabular text-xl font-semibold"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
          </Campo>
          <Campo rotulo="Data">
            <input type="date" className="field h-12" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
          </Campo>
        </div>
        <p className="text-sm text-ink-2 -mt-1">
          Falta pagar {dinheiro(fatura.restante)}. Pode pagar só uma parte.
        </p>
        <Campo rotulo="Sai de">
          <select className="field" value={contaId ?? ""} onChange={(e) => setContaId(e.target.value ? Number(e.target.value) : null)}>
            {contaId === null && <option value="">Escolha</option>}
            {ativas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Campo>
        <p className="text-sm text-ink-3">O pagamento sai do saldo da conta, mas não conta como gasto: os gastos já entraram no dia de cada compra.</p>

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
            Pagar
          </Botao>
        </RodapeModal>
      </form>
    </JanelaForm>
  );
}
