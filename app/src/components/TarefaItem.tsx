import { Check, Pencil, Trash2 } from "lucide-react";
import type { Tarefa } from "../lib/types";
import { relativo, inicioDoDia, lerData } from "../lib/format";

export function TarefaItem({
  tarefa,
  aoAlternar,
  aoEditar,
  aoApagar,
  aoVerDetalhes,
  mostrarData = false,
}: {
  tarefa: Tarefa;
  aoAlternar: (t: Tarefa) => void;
  aoEditar?: (t: Tarefa) => void;
  aoApagar?: (t: Tarefa) => void;
  aoVerDetalhes?: (t: Tarefa) => void;
  mostrarData?: boolean;
}) {
  const clicavel = !!aoVerDetalhes;
  const atrasada = !tarefa.concluida && lerData(tarefa.data_tarefa) < inicioDoDia();

  return (
    <li className="group flex items-start gap-3 py-2.5">
      <button
        onClick={() => aoAlternar(tarefa)}
        role="checkbox"
        aria-checked={tarefa.concluida}
        aria-label={tarefa.concluida ? `Desmarcar "${tarefa.titulo}"` : `Concluir "${tarefa.titulo}"`}
        className={`mt-0.5 shrink-0 w-[22px] h-[22px] rounded-full border-2 grid place-items-center transition-colors ${
          tarefa.concluida
            ? "bg-good border-good text-white"
            : "border-ink-3/60 hover:border-good hover:bg-good-soft"
        }`}
      >
        {tarefa.concluida && <Check size={13} strokeWidth={3} />}
      </button>

      <div
        className={`flex-1 min-w-0 rounded-md ${clicavel ? "cursor-pointer" : ""}`}
        onClick={aoVerDetalhes ? () => aoVerDetalhes(tarefa) : undefined}
        onKeyDown={
          aoVerDetalhes
            ? (e) => {
                if (e.key === "Enter") aoVerDetalhes(tarefa);
              }
            : undefined
        }
        role={clicavel ? "button" : undefined}
        tabIndex={clicavel ? 0 : undefined}
        title={clicavel ? "Ver detalhes" : undefined}
      >
        <p
          className={`font-medium leading-snug break-words ${clicavel ? "line-clamp-2" : ""} ${
            tarefa.concluida ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink"
          }`}
        >
          {tarefa.titulo}
        </p>
        {mostrarData && (
          <p className="text-sm mt-0.5">
            <span
              className={`whitespace-nowrap ${atrasada ? "text-bad font-semibold" : "text-ink-2 font-medium"}`}
            >
              {atrasada ? `Atrasada, ${relativo(tarefa.data_tarefa)}` : relativo(tarefa.data_tarefa)}
            </span>
          </p>
        )}
        {tarefa.descricao && (
          <p className={`text-sm text-ink-3 mt-0.5 break-words ${clicavel ? "line-clamp-2" : ""}`}>
            {tarefa.descricao}
          </p>
        )}
      </div>

      <div className="flex gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
        {aoEditar && (
          <button
            onClick={() => aoEditar(tarefa)}
            aria-label={`Editar "${tarefa.titulo}"`}
            className="p-1.5 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2"
          >
            <Pencil size={15} />
          </button>
        )}
        {aoApagar && (
          <button
            onClick={() => aoApagar(tarefa)}
            aria-label={`Apagar "${tarefa.titulo}"`}
            className="p-1.5 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </li>
  );
}
