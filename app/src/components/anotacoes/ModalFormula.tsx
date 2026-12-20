import { useState, type FormEvent } from "react";
import katex from "katex";
import { Botao, Modal } from "../ui";
import type { TipoFormula } from "./menuBarra";

const EXEMPLOS: [string, string][] = [
  ["Fração", "\\frac{a}{b}"],
  ["Raiz", "\\sqrt{x}"],
  ["Potência", "x^{2}"],
  ["Somatório", "\\sum_{i=1}^{n} i"],
  ["Integral", "\\int_{a}^{b} f(x)\\,dx"],
  ["Limite", "\\lim_{x \\to 0} f(x)"],
  ["Matriz", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}"],
];

export interface PedidoFormula {
  tipo: TipoFormula;
  latex: string;
  pos?: number;
}

export function ModalFormula({
  pedido,
  aoSalvar,
  aoRemover,
  aoFechar,
}: {
  pedido: PedidoFormula;
  aoSalvar: (latex: string) => void;
  aoRemover: () => void;
  aoFechar: () => void;
}) {
  const [latex, setLatex] = useState(pedido.latex);
  const editando = pedido.pos !== undefined;
  const previa = katex.renderToString(latex || "\\text{A fórmula aparece aqui}", {
    displayMode: pedido.tipo === "bloco",
    throwOnError: false,
  });

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    if (latex.trim()) aoSalvar(latex.trim());
  };

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={pedido.tipo === "bloco" ? "Fórmula" : "Fórmula na linha"}
      largura="max-w-xl"
    >
      <form onSubmit={salvar} className="space-y-4">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-ink-2">LaTeX</span>
          <textarea
            autoFocus
            rows={3}
            value={latex}
            spellCheck={false}
            onChange={(e) => setLatex(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) salvar(e);
            }}
            placeholder="E = mc^2"
            className="w-full resize-y rounded-xl border border-line bg-surface px-3.5 py-3 font-mono text-sm text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {EXEMPLOS.map(([nome, trecho]) => (
            <button
              key={nome}
              type="button"
              onClick={() => setLatex((atual) => (atual ? `${atual} ${trecho}` : trecho))}
              className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              {nome}
            </button>
          ))}
        </div>

        <div
          aria-label="Prévia"
          className="min-h-20 overflow-x-auto rounded-xl bg-surface-2 px-4 py-5 text-center text-lg text-ink"
          dangerouslySetInnerHTML={{ __html: previa }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs text-ink-3">Ctrl+Enter insere.</span>
          <div className="flex gap-2">
            {editando && (
              <Botao type="button" variante="fantasma" onClick={aoRemover}>
                Remover
              </Botao>
            )}
            <Botao type="button" variante="secundario" onClick={aoFechar}>
              Cancelar
            </Botao>
            <Botao type="submit" disabled={!latex.trim()}>
              {editando ? "Salvar" : "Inserir"}
            </Botao>
          </div>
        </div>
      </form>
    </Modal>
  );
}
