import { Check, Pencil, Trash2 } from "lucide-react";
import { Modal, Botao } from "./ui";
import type { Tarefa } from "../lib/types";
import { capitalizar, dataLonga, inicioDoDia, lerData, relativo } from "../lib/format";

export function TarefaDetalhes({
  tarefa,
  aoFechar,
  aoAlternar,
  aoEditar,
  aoApagar,
}: {
  tarefa: Tarefa | null;
  aoFechar: () => void;
  aoAlternar: (t: Tarefa) => void;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => void;
}) {
  const atrasada = !!tarefa && !tarefa.concluida && lerData(tarefa.data_tarefa) < inicioDoDia();
  const status = !tarefa
    ? null
    : tarefa.concluida
      ? { texto: "Concluído", classe: "bg-good-soft text-good" }
      : atrasada
        ? { texto: "Atrasado", classe: "bg-bad-soft text-bad" }
        : { texto: "Pendente", classe: "bg-gold-soft text-ink-2" };

  return (
    <Modal aberto={!!tarefa} aoFechar={aoFechar} titulo="Compromisso" largura="max-w-lg">
      {tarefa && status && (
        <div>
          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.classe}`}>
            {status.texto}
          </span>

          <h3
            className={`mt-3 font-display text-2xl font-bold leading-snug tracking-tight break-words ${
              tarefa.concluida ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink"
            }`}
          >
            {tarefa.titulo}
          </h3>

          <div className="mt-4">
            <p className="text-sm font-semibold text-ink-2">Quando</p>
            <p className="mt-1 text-[15px] text-ink">
              <span className={atrasada ? "font-semibold text-bad" : "font-semibold"}>
                {capitalizar(relativo(tarefa.data_tarefa.slice(0, 10)))}
              </span>
              <span className="text-ink-3"> · {dataLonga(lerData(tarefa.data_tarefa))}</span>
            </p>
          </div>

          <div className="mt-4">
            <p className="text-sm font-semibold text-ink-2">Detalhes</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">
              {tarefa.descricao || <span className="text-ink-3">Nenhum detalhe adicionado.</span>}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
            <Botao onClick={() => aoAlternar(tarefa)}>
              <Check size={16} /> {tarefa.concluida ? "Desmarcar" : "Concluir"}
            </Botao>
            <Botao variante="secundario" onClick={() => aoEditar(tarefa)}>
              <Pencil size={16} /> Editar
            </Botao>
            <Botao variante="fantasma" className="!text-bad hover:!bg-bad-soft" onClick={() => aoApagar(tarefa)}>
              <Trash2 size={16} /> Apagar
            </Botao>
          </div>
        </div>
      )}
    </Modal>
  );
}
