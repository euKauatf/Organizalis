import { Clock, Repeat } from "lucide-react";
import { CORES_CATEGORIA, iniciarArraste, textoHorario } from "../../lib/agenda";
import { capitalizar, dataCurta, relativo } from "../../lib/format";
import type { Categoria, Tarefa } from "../../lib/types";

type Props = {
  tarefa: Tarefa;
  aoAbrir: (t: Tarefa) => void;
};

/** Repetição que ainda não entrou na agenda, na lista do dia aberto. */
export function PrevistaItem({ tarefa, aoAbrir }: Props) {
  return (
    <li className="py-2">
      <button
        type="button"
        draggable
        onDragStart={(e) => iniciarArraste(e, tarefa)}
        onClick={() => aoAbrir(tarefa)}
        className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-dashed border-line px-2.5 py-1.5 text-left text-sm text-ink-2 hover:bg-surface-2 mouse:min-h-0"
      >
        <Repeat size={14} className="shrink-0 text-ink-3" />
        {tarefa.hora_inicio && <span className="tabular font-semibold">{tarefa.hora_inicio.slice(0, 5)}</span>}
        <span className="truncate">{tarefa.titulo}</span>
      </button>
    </li>
  );
}

/** A mesma repetição numa lista de vários dias. A linha vale também pelas `mais` seguintes, até `ate`. */
export function PrevistaComData({
  tarefa,
  aoAbrir,
  mais,
  ate,
  categoria,
}: Props & { mais: number; ate?: string; categoria?: Categoria | null }) {
  const horario = textoHorario(tarefa);
  return (
    <li>
      <button
        type="button"
        draggable
        onDragStart={(e) => iniciarArraste(e, tarefa)}
        onClick={() => aoAbrir(tarefa)}
        title="Repetição prevista"
        className="flex w-full items-start gap-3 rounded-md py-2.5 text-left"
      >
        <span className="grid h-6 w-6 -ml-px shrink-0 place-items-center text-ink-3">
          <Repeat size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-medium leading-snug break-words text-ink-2">{tarefa.titulo}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-ink-3">
            <span className="font-medium text-ink-2">{capitalizar(relativo(tarefa.data_tarefa.slice(0, 10)))}</span>
            {horario && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap tabular">
                <Clock size={13} /> {horario}
              </span>
            )}
            {categoria && (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: CORES_CATEGORIA[categoria.cor].hex }}
                />
                <span className="truncate">{categoria.nome}</span>
              </span>
            )}
            {mais > 0 && ate && (
              <span>
                e mais {mais} até {dataCurta(ate)}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
