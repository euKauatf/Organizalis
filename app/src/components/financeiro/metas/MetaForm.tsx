import { useState } from "react";
import { Modal, Campo, Botao, Confirmar } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import type { CorCategoria } from "../../../lib/types";
import { lerValor, valorParaCampo, type Conta, type Meta } from "../../../lib/financas";
import { SeloCategoria, SeletorCor, SeletorIcone } from "../Pecas";

export function MetaForm({
  meta,
  contas,
  aoFechar,
  aoMudar,
}: {
  meta: Meta | null;
  contas: Conta[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [titulo, setTitulo] = useState(meta?.titulo ?? "");
  const [alvo, setAlvo] = useState(meta ? valorParaCampo(meta.valor_alvo) : "");
  const [prazo, setPrazo] = useState(meta?.prazo?.slice(0, 10) ?? "");
  const [contaId, setContaId] = useState<number | null>(meta?.conta_id ?? null);
  const [jaGuardado, setJaGuardado] = useState("");
  const [cor, setCor] = useState<CorCategoria>(meta?.cor ?? "verde");
  const [icone, setIcone] = useState(meta?.icone ?? "porquinho");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const disponiveis = contas.filter((c) => !c.arquivada || c.id === meta?.conta_id);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const valorAlvo = lerValor(alvo);
    if (!titulo.trim()) return setErro("Dê um nome para a meta.");
    if (!(valorAlvo > 0)) return setErro("Informe quanto você quer juntar.");
    const guardado = jaGuardado.trim() ? lerValor(jaGuardado) : 0;
    if (!(guardado >= 0)) return setErro("O valor já guardado não pode ser negativo.");
    setSalvando(true);
    try {
      const corpo = { titulo, valor_alvo: valorAlvo, prazo: prazo || null, conta_id: contaId, cor, icone, ja_guardado: guardado };
      if (meta) await api(`/api/financas/metas/${meta.id}`, { method: "PUT", body: corpo });
      else await api("/api/financas/metas", { method: "POST", body: corpo });
      toast(meta ? "Meta atualizada." : "Meta criada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    if (!meta) return;
    setApagar(false);
    try {
      await api(`/api/financas/metas/${meta.id}`, { method: "DELETE" });
      toast("Meta apagada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <Modal aberto={!apagar} aoFechar={aoFechar} titulo={meta ? "Editar meta" : "Nova meta"} largura="max-w-lg">
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <div className="flex items-end gap-3">
            <SeloCategoria cor={cor} icone={icone} tamanho={44} />
            <Campo rotulo="O que você quer alcançar" className="flex-1">
              <input autoFocus maxLength={80} className="field" placeholder="Viagem para a praia" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </Campo>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Quanto juntar (R$)">
              <input inputMode="decimal" className="field tabular" placeholder="0,00" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
            </Campo>
            <Campo rotulo="Até quando (opcional)">
              <input type="date" className="field" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
            </Campo>
          </div>

          <Campo
            rotulo="Onde o dinheiro fica"
            dica={
              contaId
                ? "Guardar vira uma transferência para essa conta, e retirar, uma transferência de volta."
                : "O dinheiro continua nas suas contas; a meta só marca quanto já é dela."
            }
          >
            <select className="field" value={contaId ?? ""} onChange={(e) => setContaId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Em nenhuma conta específica</option>
              {disponiveis.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>

          {!meta && (
            <Campo rotulo="Já tenho guardado (R$, opcional)" dica="Entra na meta sem mexer no saldo das contas.">
              <input inputMode="decimal" className="field tabular" placeholder="0,00" value={jaGuardado} onChange={(e) => setJaGuardado(e.target.value)} />
            </Campo>
          )}

          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Cor</legend>
            <SeletorCor valor={cor} aoMudar={setCor} />
          </fieldset>
          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Ícone</legend>
            <SeletorIcone valor={icone} aoMudar={setIcone} />
          </fieldset>

          {erro && (
            <p role="alert" className="text-sm font-medium text-bad">
              {erro}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {meta ? (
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
                {meta ? "Salvar" : "Criar meta"}
              </Botao>
            </div>
          </div>
        </form>
      </Modal>
      <Confirmar
        aberto={apagar}
        titulo="Apagar meta?"
        texto={meta ? `"${meta.titulo}" e o histórico dela somem. As transferências já feitas entre contas continuam.` : undefined}
        aoCancelar={() => setApagar(false)}
        aoConfirmar={confirmarApagar}
      />
    </>
  );
}
