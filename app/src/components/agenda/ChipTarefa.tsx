import { Repeat } from "lucide-react";
import type { Categoria, Tarefa } from "../../lib/types";
import { CORES_CATEGORIA, iniciarArraste } from "../../lib/agenda";
import { inicioDoDia, lerData } from "../../lib/format";

function horaCurta(hora: string): string {
  const [h, min] = hora.split(":");
  return `${Number(h)}h${min === "00" ? "" : min}`;
}

const TAMANHOS = {
  linha: "truncate px-1.5 py-0.5 text-micro leading-tight",
  bloco: "px-1.5 py-1 text-micro leading-tight",
  semana: "px-2.5 py-2 text-sm leading-snug @min-[660px]:px-2 @min-[660px]:py-1.5 @min-[660px]:text-xs",
};

export function ChipTarefa({
  tarefa,
  aoAbrir,
  tamanho = "linha",
  categoria,
  prevista = false,
}: {
  tarefa: Tarefa;
  aoAbrir: (t: Tarefa) => void;
  tamanho?: keyof typeof TAMANHOS;
  categoria?: Categoria | null;
  prevista?: boolean;
}) {
  const atrasada = !prevista && !tarefa.concluida && lerData(tarefa.data_tarefa) < inicioDoDia();
  const hora = tarefa.hora_inicio ? horaCurta(tarefa.hora_inicio) : null;
  const hex = categoria ? CORES_CATEGORIA[categoria.cor].hex : null;

  const corPorCategoria = hex && !tarefa.concluida && !atrasada;
  const estilo: React.CSSProperties = {
    ...(hex ? { borderLeft: `3px solid ${hex}` } : {}),
    ...(corPorCategoria ? { backgroundColor: `${hex}26` } : {}),
  };

  const texto = (
    <>
      {prevista && <Repeat size={10} className="-mt-px mr-0.5 inline" />}
      {hora && (
        <span className={`font-semibold tabular ${tamanho === "semana" ? "@min-[660px]:block" : ""}`}>{hora}</span>
      )}{" "}
      {tarefa.titulo}
    </>
  );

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
      className={`relative w-full min-w-0 rounded-md text-left transition-[filter] hover:brightness-95 ${
        prevista ? "cursor-pointer border border-dashed border-line opacity-70" : "cursor-grab active:cursor-grabbing"
      } ${TAMANHOS[tamanho]} ${
        tarefa.concluida && !prevista
          ? "bg-surface-2 text-ink-3 line-through"
          : atrasada
            ? "bg-bad-soft text-bad"
            : corPorCategoria
              ? "text-ink"
              : "bg-gold-soft text-ink"
      }`}
    >
      {tamanho === "linha" ? (
        texto
      ) : (
        <span className={`break-words ${tamanho === "semana" ? "line-clamp-5" : "line-clamp-2"}`}>{texto}</span>
      )}
    </button>
  );
}
