import { useEffect, useState } from "react";
import { Modal, Campo, Botao } from "../ui";
import type { Transacao } from "../../lib/types";
import { hojeISO } from "../../lib/format";

export const CATEGORIAS_PADRAO = [
  "Alimentação",
  "Mercado",
  "Transporte",
  "Moradia",
  "Lazer",
  "Saúde",
  "Educação",
  "Igreja",
  "Pessoal",
  "Salário",
  "Freela",
];
export const METODOS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto"];

export type DadosTransacao = Omit<Transacao, "id">;

export function TransacaoForm({
  aberto,
  transacao,
  categoriasUsadas,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  transacao: Transacao | null;
  categoriasUsadas: string[];
  aoFechar: () => void;
  aoSalvar: (d: DadosTransacao) => Promise<void>;
}) {
  const vazio = {
    tipo: "saida" as Transacao["tipo"],
    descricao: "",
    categoria: "Alimentação",
    metodo_pgto: "Pix",
    valor: "",
    data: hojeISO(),
  };
  const [f, setF] = useState(vazio);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setF(
      transacao
        ? { ...transacao, valor: String(transacao.valor), data: transacao.data.slice(0, 10) }
        : vazio,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, transacao]);

  const categorias = [...new Set([...CATEGORIAS_PADRAO, ...categoriasUsadas])];

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = parseFloat(f.valor.replace(",", "."));
    if (!valor || valor <= 0) return;
    setSalvando(true);
    try {
      await aoSalvar({ ...f, valor, descricao: f.descricao.trim(), categoria: f.categoria.trim() || "Outros" });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo={transacao ? "Editar lançamento" : "Novo lançamento"}>
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-surface-2 rounded-xl" role="radiogroup" aria-label="Tipo">
          {(["saida", "entrada"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={f.tipo === t}
              onClick={() => setF({ ...f, tipo: t })}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                f.tipo === t
                  ? t === "saida"
                    ? "bg-surface text-bad shadow-sm"
                    : "bg-surface text-good shadow-sm"
                  : "text-ink-2"
              }`}
            >
              {t === "saida" ? "Saída" : "Entrada"}
            </button>
          ))}
        </div>

        <Campo rotulo="Descrição">
          <input
            required
            autoFocus
            className="field"
            value={f.descricao}
            onChange={(e) => setF({ ...f, descricao: e.target.value })}
            placeholder={f.tipo === "saida" ? "Almoço no centro" : "Salário de dezembro"}
          />
        </Campo>

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor (R$)">
            <input
              required
              inputMode="decimal"
              className="field tabular"
              value={f.valor}
              onChange={(e) => setF({ ...f, valor: e.target.value })}
              placeholder="0,00"
            />
          </Campo>
          <Campo rotulo="Data">
            <input required type="date" className="field" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />
          </Campo>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Categoria">
            <input
              list="categorias-brain"
              className="field"
              value={f.categoria}
              onChange={(e) => setF({ ...f, categoria: e.target.value })}
            />
            <datalist id="categorias-brain">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Campo>
          <Campo rotulo="Pagamento">
            <select className="field" value={f.metodo_pgto} onChange={(e) => setF({ ...f, metodo_pgto: e.target.value })}>
              {[...new Set([...METODOS, f.metodo_pgto])].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Campo>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            {transacao ? "Salvar alterações" : "Adicionar"}
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
