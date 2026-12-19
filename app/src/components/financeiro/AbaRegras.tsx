import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Painel, Vazio, Botao, Modal, Campo } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import type { RegraDinheiro } from "../../lib/types";
import { dinheiro } from "../../lib/format";

const TIPOS: Record<string, string> = {
  geral: "Livre",
  meta: "Metas",
  emergencia: "Emergência",
  investimento: "Investimento",
};
const CORES = ["bg-accent", "bg-gold", "bg-good", "bg-[#3e7c86]", "bg-bad", "bg-ink-3"];

export function AbaRegras({
  regras,
  entradas,
  aoMudar,
}: {
  regras: RegraDinheiro[];
  entradas: number;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [nova, setNova] = useState(false);
  const [f, setF] = useState({ titulo: "", porcentagem: "", tipo_alvo: "geral" });
  const soma = regras.reduce((s, r) => s + Number(r.porcentagem), 0);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/regras", {
        method: "POST",
        body: { ...f, titulo: f.titulo.trim(), porcentagem: parseFloat(f.porcentagem.replace(",", ".")) },
      });
      toast("Regra criada.");
      setNova(false);
      setF({ titulo: "", porcentagem: "", tipo_alvo: "geral" });
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  const apagar = async (r: RegraDinheiro) => {
    try {
      await api(`/api/regras/${r.id}`, { method: "DELETE" });
      toast("Regra apagada.");
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <div className="space-y-6">
      <Painel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-ink-2">Quanto das entradas já tem destino</p>
            <p className={`font-display text-3xl font-bold tracking-tight tabular ${soma > 100 ? "text-bad" : ""}`}>
              {soma.toLocaleString("pt-BR")}%
            </p>
            <p className="text-sm text-ink-3 mt-0.5">
              {soma === 100
                ? "Cada real que entra já tem para onde ir."
                : soma > 100
                  ? `Passou ${(soma - 100).toLocaleString("pt-BR")}% do total. Ajuste alguma regra.`
                  : `Faltam ${(100 - soma).toLocaleString("pt-BR")}% para fechar a divisão.`}
            </p>
          </div>
          <Botao onClick={() => setNova(true)}>
            <Plus size={17} /> Nova regra
          </Botao>
        </div>
        {regras.length > 0 && (
          <div className="mt-5 h-3 rounded-full bg-surface-2 overflow-hidden flex" aria-hidden>
            {regras.map((r, i) => (
              <div key={r.id} className={`${CORES[i % CORES.length]} h-full`} style={{ width: `${Math.min(Number(r.porcentagem), 100)}%` }} title={r.titulo} />
            ))}
          </div>
        )}
      </Painel>

      <Painel className="p-4 sm:p-6">
        {regras.length === 0 ? (
          <Vazio titulo="Nenhuma regra" texto="Ex.: 10% dízimo, 20% investimento, 10% reserva. O valor de cada uma é calculado sobre as entradas do mês." />
        ) : (
          <ul className="divide-y divide-line">
            {regras.map((r, i) => (
              <li key={r.id} className="group flex items-center gap-3 py-3">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${CORES[i % CORES.length]}`} />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{r.titulo}</p>
                  <p className="text-xs text-ink-3">
                    {Number(r.porcentagem).toLocaleString("pt-BR")}% das entradas, {TIPOS[r.tipo_alvo] ?? r.tipo_alvo}
                  </p>
                </div>
                <span className="tabular font-semibold">{dinheiro((entradas * Number(r.porcentagem)) / 100)}</span>
                <button onClick={() => apagar(r)} aria-label={`Apagar regra ${r.titulo}`} className="p-1.5 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft md:opacity-0 md:group-hover:opacity-100 focus:opacity-100">
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Painel>
      <p className="text-xs text-ink-3">Valores calculados sobre {dinheiro(entradas)} de entradas no mês selecionado.</p>

      <Modal aberto={nova} aoFechar={() => setNova(false)} titulo="Nova regra">
        <form onSubmit={criar} className="space-y-4">
          <Campo rotulo="Nome">
            <input required autoFocus className="field" placeholder="Dízimo" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Porcentagem">
              <input required inputMode="decimal" className="field tabular" placeholder="10" value={f.porcentagem} onChange={(e) => setF({ ...f, porcentagem: e.target.value })} />
            </Campo>
            <Campo rotulo="Destino">
              <select className="field" value={f.tipo_alvo} onChange={(e) => setF({ ...f, tipo_alvo: e.target.value })}>
                {Object.entries(TIPOS).map(([v, r]) => (
                  <option key={v} value={v}>{r}</option>
                ))}
              </select>
            </Campo>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Botao type="button" variante="secundario" onClick={() => setNova(false)}>Cancelar</Botao>
            <Botao type="submit">Criar regra</Botao>
          </div>
        </form>
      </Modal>
    </div>
  );
}
