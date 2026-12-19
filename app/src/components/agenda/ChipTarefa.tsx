import { Repeat } from "lucide-react";
import type { Categoria, Tarefa } from "../../lib/types";
import { CORES_CATEGORIA, iniciarArraste } from "../../lib/agenda";
import { inicioDoDia, lerData } from "../../lib/format";

/**
 * Compromisso dentro do calendário: clique abre os detalhes, arrastar muda o dia.
 * `prevista`: repetição que ainda não existe no banco (só aparece; não arrasta).
 */
export function ChipTarefa({
  tarefa,
  aoAbrir,
  grande = false,
  categoria,
  prevista = false,
}: {
  tarefa: Tarefa;
  aoAbrir: (t: Tarefa) => void;
  /** Visão de semana: letra maior e até 2 linhas. */
  grande?: boolean;
  categoria?: Categoria | null;
  prevista?: boolean;
}) {
  const atrasada = !prevista && !tarefa.concluida && lerData(tarefa.data_tarefa) < inicioDoDia();
  const hora = tarefa.hora_inicio?.slice(0, 5);
  const hex = categoria ? CORES_CATEGORIA[categoria.cor].hex : null;

  // Concluído e atrasado têm prioridade sobre a cor da categoria; a categoria vira a borda.
  const corPorCategoria = hex && !tarefa.concluida && !atrasada;
  const estilo: React.CSSProperties = {
    ...(hex ? { borderLeft: `3px solid ${hex}` } : {}),
    ...(corPorCategoria ? { backgroundColor: `${hex}26` } : {}),
  };

  return (
    <button
      type="button"
      draggable={!prevista}
      onDragStart={prevista ? undefined : (e) => iniciarArraste(e, tarefa)}
      onClick={(e) => {
        e.stopPropagation();
        aoAbrir(tarefa);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      title={prevista ? `${tarefa.titulo} (repetição prevista)` : tarefa.titulo}
      style={estilo}
      className={`w-full min-w-0 text-left rounded transition-[filter] hover:brightness-95 ${
        prevista ? "cursor-pointer opacity-60 border border-dashed border-line" : "cursor-grab active:cursor-grabbing"
      } ${
        grande ? "text-xs leading-snug px-1.5 py-1" : "text-[11px] leading-tight px-1 py-0.5 truncate"
      } ${
        tarefa.concluida && !prevista
          ? "text-ink-3 line-through bg-surface-2"
          : atrasada
            ? "bg-bad-soft text-bad"
            : corPorCategoria
              ? "text-ink"
              : "bg-gold-soft text-ink"
      }`}
    >
      {grande ? (
        // semana: horário em cima, título embaixo em até 2 linhas
        <>
          {(hora || prevista) && (
            <span className="flex items-center gap-1 font-semibold tabular">
              {prevista && <Repeat size={10} />}
              {hora}
            </span>
          )}
          <span className="line-clamp-2 break-words">{tarefa.titulo}</span>
        </>
      ) : (
        <>
          {prevista && <Repeat size={10} className="inline mr-0.5 -mt-px" />}
          {hora && <span className="font-semibold tabular mr-1">{hora}</span>}
          {tarefa.titulo}
        </>
      )}
    </button>
  );
}
