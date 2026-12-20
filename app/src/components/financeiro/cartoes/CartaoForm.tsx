import { useState } from "react";
import { Modal, Campo, Botao, Confirmar } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import type { CorCategoria } from "../../../lib/types";
import { lerValor, valorParaCampo, type Cartao, type Conta } from "../../../lib/financas";
import { SeloCartao, SeletorCor } from "../Pecas";

export function CartaoForm({
  cartao,
  contas,
  aoFechar,
  aoMudar,
}: {
  cartao: Cartao | null;
  contas: Conta[];
  aoFechar: () => void;
  aoMudar: (id?: number) => void;
}) {
  const toast = useToast();
  const [nome, setNome] = useState(cartao?.nome ?? "");
  const [limite, setLimite] = useState(cartao ? valorParaCampo(cartao.limite) : "");
  const [fechamento, setFechamento] = useState(String(cartao?.dia_fechamento ?? ""));
  const [vencimento, setVencimento] = useState(String(cartao?.dia_vencimento ?? ""));
  const [contaId, setContaId] = useState<number | null>(
    cartao ? cartao.conta_pagamento_id : (contas.find((c) => !c.arquivada)?.id ?? null),
  );
  const [cor, setCor] = useState<CorCategoria>(cartao?.cor ?? "roxo");
  const [arquivado, setArquivado] = useState(cartao?.arquivado ?? false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const disponiveis = contas.filter((c) => !c.arquivada || c.id === cartao?.conta_pagamento_id);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    if (!nome.trim()) return setErro("Dê um nome para o cartão.");
    const l = limite.trim() ? lerValor(limite) : 0;
    if (!(l >= 0)) return setErro("O limite precisa ser um valor válido.");
    const f = Number(fechamento);
    const v = Number(vencimento);
    if (!Number.isInteger(f) || f < 1 || f > 31) return setErro("O dia de fechamento vai de 1 a 31.");
    if (!Number.isInteger(v) || v < 1 || v > 31) return setErro("O dia de vencimento vai de 1 a 31.");
    setSalvando(true);
    try {
      const corpo = { nome, limite: l, dia_fechamento: f, dia_vencimento: v, conta_pagamento_id: contaId, cor, arquivado };
      const salvo = cartao
        ? await api<Cartao>(`/api/financas/cartoes/${cartao.id}`, { method: "PUT", body: corpo })
        : await api<Cartao>("/api/financas/cartoes", { method: "POST", body: corpo });
      toast(cartao ? "Cartão atualizado." : "Cartão criado.");
      aoFechar();
      aoMudar(salvo.id);
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    if (!cartao) return;
    setApagar(false);
    try {
      await api(`/api/financas/cartoes/${cartao.id}`, { method: "DELETE" });
      toast("Cartão apagado.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <Modal aberto={!apagar} aoFechar={aoFechar} titulo={cartao ? "Editar cartão" : "Novo cartão"} largura="max-w-lg">
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <div className="flex items-end gap-3">
            <SeloCartao cor={cor} tamanho={44} />
            <Campo rotulo="Nome" className="flex-1">
              <input autoFocus maxLength={60} className="field" placeholder="Nubank" value={nome} onChange={(e) => setNome(e.target.value)} />
            </Campo>
          </div>

          <Campo rotulo="Limite (R$)">
            <input inputMode="decimal" className="field tabular" placeholder="0,00" value={limite} onChange={(e) => setLimite(e.target.value)} />
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Fecha no dia">
              <input inputMode="numeric" className="field tabular" placeholder="3" value={fechamento} onChange={(e) => setFechamento(e.target.value.replace(/\D/g, "").slice(0, 2))} />
            </Campo>
            <Campo rotulo="Vence no dia">
              <input inputMode="numeric" className="field tabular" placeholder="10" value={vencimento} onChange={(e) => setVencimento(e.target.value.replace(/\D/g, "").slice(0, 2))} />
            </Campo>
          </div>
          <p className="text-sm text-ink-3 -mt-2">Compras feitas a partir do dia de fechamento entram na fatura seguinte.</p>

          <Campo rotulo="Paga a fatura com">
            <select className="field" value={contaId ?? ""} onChange={(e) => setContaId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Escolho na hora de pagar</option>
              {disponiveis.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>

          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Cor</legend>
            <SeletorCor valor={cor} aoMudar={setCor} />
          </fieldset>

          {cartao && (
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink-2 cursor-pointer select-none w-fit">
              <input type="checkbox" className="w-4 h-4 accent-[var(--accent)]" checked={arquivado} onChange={(e) => setArquivado(e.target.checked)} />
              Arquivar (some das listas, o histórico fica)
            </label>
          )}

          {erro && (
            <p role="alert" className="text-sm font-medium text-bad">
              {erro}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {cartao ? (
              <Botao type="button" variante="fantasma" className="!text-bad" onClick={() => setApagar(true)}>
                Apagar
              </Botao>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Botao type="button" variante="secundario" onClick={aoFechar}>
                Cancelar
              </Botao>
              <Botao type="submit" carregando={salvando}>
                {cartao ? "Salvar" : "Criar cartão"}
              </Botao>
            </div>
          </div>
        </form>
      </Modal>
      <Confirmar
        aberto={apagar}
        titulo="Apagar cartão?"
        texto="Só dá para apagar um cartão sem compras. Se ele já tiver compras, arquive."
        aoCancelar={() => setApagar(false)}
        aoConfirmar={confirmarApagar}
      />
    </>
  );
}
