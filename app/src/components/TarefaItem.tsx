import { Check, Clock, Pencil, Repeat, Trash2 } from "lucide-react";
import type { Categoria, Tarefa } from "../lib/types";
import { capitalizar, relativo, inicioDoDia, lerData } from "../lib/format";
import { CORES_CATEGORIA, iniciarArraste, textoHorario } from "../lib/agenda";
import { textoRepeticao } from "../lib/repeticao";

export function TarefaItem({
  tarefa,
  aoAlternar,
  aoEditar,
  aoApagar,
  aoVerDetalhes,
  mostrarData = false,
  arrastavel = false,
  categoria,
}: {
  tarefa: Tarefa;
  aoAlternar: (t: Tarefa) => void;
  aoEditar?: (t: Tarefa) => void;
  aoApagar?: (t: Tarefa) => void;
  aoVerDetalhes?: (t: Tarefa) => void;
  mostrarData?: boolean;
  /** Permite arrastar o item para um dia do calendário da Agenda. */
  arrastavel?: boolean;
  /** Categoria do compromisso, já resolvida pelo id. */
  categoria?: Categoria | null;
}) {
  const clicavel = !!aoVerDetalhes;
  const horario = textoHorario(tarefa);
  const atrasada = !tarefa.concluida && lerData(tarefa.data_tarefa) < inicioDoDia();

  return (
    <li
      className="group flex items-start gap-3 py-2.5"
      draggable={arrastavel || undefined}
      onDragStart={arrastavel ? (e) => iniciarArraste(e, tarefa) : undefined}
    >
      <button
        onClick={() => aoAlternar(tarefa)}
        role="checkbox"
        aria-checked={tarefa.concluida}
        aria-label={tarefa.concluida ? `Desmarcar "${tarefa.titulo}"` : `Concluir "${tarefa.titulo}"`}
        className="-m-2.5 h-11 w-11 shrink-0 grid place-items-center"
      >
        <span
          className={`w-[22px] h-[22px] rounded-full border-2 grid place-items-center transition-colors ${
            tarefa.concluida
              ? "bg-good border-good text-good-ink"
              : "border-ink-3/60 hover:border-good hover:bg-good-soft"
          }`}
        >
          <Check
            size={13}
            strokeWidth={3}
            className={`transition-[opacity,scale] duration-150 ${tarefa.concluida ? "" : "scale-50 opacity-0"}`}
          />
        </span>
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
          className={`font-medium leading-snug break-words line-through transition-colors duration-150 ${clicavel ? "line-clamp-2" : ""} ${
            tarefa.concluida ? "text-ink-3 decoration-ink-3/50" : "text-ink decoration-transparent"
          }`}
        >
          {tarefa.titulo}
        </p>
        {(mostrarData || horario || tarefa.repeticao || categoria) && (
          // em telas estreitas a data pode quebrar; nas outras, cada pedaço fica inteiro numa linha
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm">
            {mostrarData && (
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink-2 sm:whitespace-nowrap">
                {atrasada && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-bad" />}
                {atrasada ? `Atrasado, ${relativo(tarefa.data_tarefa)}` : capitalizar(relativo(tarefa.data_tarefa))}
              </span>
            )}
            {horario && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-2 tabular">
                <Clock size={13} /> {horario}
              </span>
            )}
            {tarefa.repeticao && (
              <span className="inline-flex min-w-0 items-start gap-1 text-ink-3">
                <Repeat size={13} className="mt-[0.2em] shrink-0" /> {textoRepeticao({ ...tarefa.repeticao, fim: null })}
              </span>
            )}
            {categoria && (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-ink-3">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: CORES_CATEGORIA[categoria.cor].hex }}
                />
                <span className="truncate">{categoria.nome}</span>
              </span>
            )}
          </p>
        )}
        {tarefa.descricao && (
          <p className={`text-sm text-ink-3 mt-0.5 break-words ${clicavel ? "line-clamp-2" : ""}`}>
            {tarefa.descricao}
          </p>
        )}
      </div>

      <div className={`gap-0.5 opacity-100 pointer-fine:md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity ${clicavel ? "hidden md:flex" : "flex"}`}>
        {aoEditar && (
          <button
            onClick={() => aoEditar(tarefa)}
            aria-label={`Editar "${tarefa.titulo}"`}
            className="grid h-11 w-11 place-items-center rounded-md text-ink-3 hover:text-ink hover:bg-surface-2 mouse:h-auto mouse:w-auto mouse:p-1.5"
          >
            <Pencil size={15} />
          </button>
        )}
        {aoApagar && (
          <button
            onClick={() => aoApagar(tarefa)}
            aria-label={`Apagar "${tarefa.titulo}"`}
            className="grid h-11 w-11 place-items-center rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft mouse:h-auto mouse:w-auto mouse:p-1.5"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </li>
  );
}
