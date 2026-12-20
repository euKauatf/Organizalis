import { useState } from "react";
import { Modal, Campo, Botao } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import { dinheiro, hojeISO } from "../../../lib/format";
import { lerValor, ritmoMeta, valorParaCampo, type Conta, type Meta } from "../../../lib/financas";

export type TipoMovimento = "guardar" | "retirar";

export function MovimentoForm({
  meta,
  tipoInicial,
  contas,
  aoFechar,
  aoMudar,
}: {
  meta: Meta;
  tipoInicial: TipoMovimento;
  contas: Conta[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const outras = contas.filter((c) => !c.arquivada && c.id !== meta.conta_id);
  const ritmo = ritmoMeta(meta);
  const sugestao = ritmo.porMes && ritmo.porMes > meta.guardado_mes ? ritmo.porMes - meta.guardado_mes : null;

  const [tipo, setTipo] = useState<TipoMovimento>(tipoInicial);
  const [valor, setValor] = useState(tipoInicial === "guardar" && sugestao ? valorParaCampo(sugestao) : "");
  const [data, setData] = useState(hojeISO());
  const [contaId, setContaId] = useState<number | null>(meta.conta_id ? (outras[0]?.id ?? null) : null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const nomeContaMeta = contas.find((c) => c.id === meta.conta_id)?.nome;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    if (tipo === "retirar" && v > meta.guardado + 0.001) return setErro(`A meta tem só ${dinheiro(meta.guardado)} guardado.`);
    setSalvando(true);
    try {
      await api(`/api/financas/metas/${meta.id}/movimentos`, {
        method: "POST",
        body: { tipo, valor: v, data, conta_id: meta.conta_id ? contaId : null },
      });
      toast(tipo === "guardar" ? `${dinheiro(v)} guardado em "${meta.titulo}".` : `${dinheiro(v)} retirado de "${meta.titulo}".`);
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={meta.titulo} largura="max-w-md">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-1 p-1 bg-surface-2 rounded-xl" role="radiogroup" aria-label="O que fazer">
          {(["guardar", "retirar"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              disabled={t === "retirar" && meta.guardado <= 0}
              onClick={() => {
                setTipo(t);
                setErro(null);
              }}
              className={`min-h-10 rounded-lg text-sm font-semibold transition-colors disabled:opacity-40 ${
                tipo === t ? `bg-surface shadow-sm ${t === "guardar" ? "text-good" : "text-ink"}` : "text-ink-2 hover:text-ink"
              }`}
            >
              {t === "guardar" ? "Guardar" : "Retirar"}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Campo rotulo="Valor">
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 font-semibold">R$</span>
              <input
                autoFocus
                inputMode="decimal"
                className="field h-12 !pl-11 tabular text-xl font-semibold"
                placeholder="0,00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
          </Campo>
          <Campo rotulo="Data">
            <input type="date" className="field h-12" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
          </Campo>
        </div>

        {tipo === "guardar" && sugestao !== null && (
          <p className="text-sm text-ink-2 -mt-1">
            Para chegar no prazo, faltam {dinheiro(sugestao)} neste mês.
          </p>
        )}
        {tipo === "retirar" && <p className="text-sm text-ink-2 -mt-1">Guardado na meta: {dinheiro(meta.guardado)}.</p>}

        {meta.conta_id ? (
          <Campo
            rotulo={tipo === "guardar" ? `Sai de qual conta (vai para ${nomeContaMeta ?? "a conta da meta"})` : `Volta para qual conta (sai de ${nomeContaMeta ?? "a conta da meta"})`}
          >
            <select className="field" value={contaId ?? ""} onChange={(e) => setContaId(e.target.value ? Number(e.target.value) : null)}>
              {outras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
              <option value="">{tipo === "guardar" ? "Não mexer nas contas (rendimento ou já estava lá)" : "Não mexer nas contas"}</option>
            </select>
          </Campo>
        ) : (
          <p className="text-sm text-ink-3">Essa meta não tem conta própria, então o saldo das contas não muda.</p>
        )}

        {erro && (
          <p role="alert" className="text-sm font-medium text-bad">
            {erro}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            {tipo === "guardar" ? "Guardar" : "Retirar"}
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
