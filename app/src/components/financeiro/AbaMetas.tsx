import { useState } from "react";
import { Plus, Trash2, PiggyBank } from "lucide-react";
import { Painel, Vazio, Botao, Modal, Campo, Confirmar, Progresso } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import type { Meta } from "../../lib/types";
import { dinheiro } from "../../lib/format";

export function AbaMetas({ metas, aoMudar }: { metas: Meta[]; aoMudar: () => void }) {
  const toast = useToast();
  const [nova, setNova] = useState(false);
  const [f, setF] = useState({ titulo: "", valor_alvo: "", valor_atual: "" });
  const [depositar, setDepositar] = useState<Meta | null>(null);
  const [valorDep, setValorDep] = useState("");
  const [paraApagar, setParaApagar] = useState<Meta | null>(null);

  const num = (s: string) => parseFloat(s.replace(",", ".")) || 0;

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/metas", {
        method: "POST",
        body: { titulo: f.titulo.trim(), valor_alvo: num(f.valor_alvo), valor_atual: num(f.valor_atual) },
      });
      toast("Meta criada.");
      setNova(false);
      setF({ titulo: "", valor_alvo: "", valor_atual: "" });
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositar || num(valorDep) <= 0) return;
    try {
      await api(`/api/metas/${depositar.id}/depositar`, { method: "PUT", body: { valor_adicional: num(valorDep) } });
      toast(`${dinheiro(num(valorDep))} guardado em "${depositar.titulo}".`);
      setDepositar(null);
      setValorDep("");
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const apagar = async (m: Meta) => {
    try {
      await api(`/api/metas/${m.id}`, { method: "DELETE" });
      toast("Meta apagada.");
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-ink-2 text-sm max-w-md">
          Guardar dinheiro numa meta também lança uma saída no mês, para o saldo bater.
        </p>
        <Botao onClick={() => setNova(true)}>
          <Plus size={17} /> Nova meta
        </Botao>
      </div>

      {metas.length === 0 ? (
        <Painel>
          <Vazio icone={<PiggyBank size={30} />} titulo="Nenhuma meta ainda" texto="Uma corda nova para o violão, uma viagem, a reserva de emergência." />
        </Painel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {metas.map((m) => {
            const pct = m.valor_alvo > 0 ? (Number(m.valor_atual) / Number(m.valor_alvo)) * 100 : 0;
            const falta = Math.max(0, Number(m.valor_alvo) - Number(m.valor_atual));
            const concluida = pct >= 100;
            return (
              <Painel key={m.id} as="article" className="p-5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-lg leading-snug">{m.titulo}</h3>
                  <button onClick={() => setParaApagar(m)} aria-label={`Apagar meta ${m.titulo}`} className="p-1.5 -mr-1.5 -mt-1 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft">
                    <Trash2 size={15} />
                  </button>
                </div>
                <p className="font-display text-[1.9rem] font-bold tracking-tight tabular mt-3">
                  {Math.min(100, Math.round(pct))}%
                </p>
                <div className="mt-2">
                  <Progresso valor={pct} cor={concluida ? "bg-good" : "bg-accent"} />
                </div>
                <p className="text-sm text-ink-2 mt-2 tabular">
                  {dinheiro(m.valor_atual)} de {dinheiro(m.valor_alvo)}
                </p>
                <p className={`text-sm mt-0.5 ${concluida ? "text-good font-semibold" : "text-ink-3"}`}>
                  {concluida ? "Meta alcançada" : `Faltam ${dinheiro(falta)}`}
                </p>
                <div className="mt-4 pt-4 border-t border-line">
                  <Botao variante="secundario" tamanho="sm" className="w-full" onClick={() => setDepositar(m)}>
                    Guardar dinheiro
                  </Botao>
                </div>
              </Painel>
            );
          })}
        </div>
      )}

      <Modal aberto={nova} aoFechar={() => setNova(false)} titulo="Nova meta">
        <form onSubmit={criar} className="space-y-4">
          <Campo rotulo="O que você quer alcançar">
            <input required autoFocus className="field" placeholder="Violão novo" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor da meta (R$)">
              <input required inputMode="decimal" className="field tabular" value={f.valor_alvo} onChange={(e) => setF({ ...f, valor_alvo: e.target.value })} />
            </Campo>
            <Campo rotulo="Já guardado (R$)">
              <input inputMode="decimal" className="field tabular" placeholder="0,00" value={f.valor_atual} onChange={(e) => setF({ ...f, valor_atual: e.target.value })} />
            </Campo>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Botao type="button" variante="secundario" onClick={() => setNova(false)}>Cancelar</Botao>
            <Botao type="submit">Criar meta</Botao>
          </div>
        </form>
      </Modal>

      <Modal aberto={!!depositar} aoFechar={() => setDepositar(null)} titulo={depositar ? `Guardar em "${depositar.titulo}"` : ""} largura="max-w-sm">
        <form onSubmit={guardar} className="space-y-4">
          <Campo rotulo="Quanto (R$)" dica="Vira uma saída de hoje, na categoria Investimento/Meta.">
            <input required autoFocus inputMode="decimal" className="field tabular text-lg" placeholder="0,00" value={valorDep} onChange={(e) => setValorDep(e.target.value)} />
          </Campo>
          <div className="flex justify-end gap-2">
            <Botao type="button" variante="secundario" onClick={() => setDepositar(null)}>Cancelar</Botao>
            <Botao type="submit">Guardar</Botao>
          </div>
        </form>
      </Modal>

      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar meta?"
        texto={paraApagar ? `"${paraApagar.titulo}" e o progresso dela serão apagados. Os lançamentos já feitos continuam.` : undefined}
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </div>
  );
}
