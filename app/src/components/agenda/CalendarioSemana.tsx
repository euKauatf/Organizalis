import { Plus } from "lucide-react";
import type { Categoria, Tarefa } from "../../lib/types";
import { useSoltarEmDia } from "../../lib/agenda";
import { DIAS_SEMANA_CURTO, isoDia, mesmoDia, MESES, somarDias } from "../../lib/format";
import { ChipTarefa } from "./ChipTarefa";

/** Os 7 dias da semana do dia selecionado, com todos os compromissos de cada dia. */
export function CalendarioSemana({
  diaSel,
  hoje,
  porDia,
  aoSelecionar,
  aoCriarNoDia,
  aoAbrir,
  aoSoltar,
  previstas,
  catPorId,
}: {
  diaSel: Date;
  hoje: Date;
  porDia: Map<string, Tarefa[]>;
  aoSelecionar: (d: Date) => void;
  aoCriarNoDia: (d: Date) => void;
  aoAbrir: (t: Tarefa) => void;
  aoSoltar: (id: number, dia: string) => void;
  /** Repetições futuras que ainda não existem no banco. */
  previstas: Map<string, Tarefa[]>;
  catPorId: Map<number, Categoria>;
}) {
  const soltar = useSoltarEmDia(aoSoltar);
  const inicio = somarDias(diaSel, -diaSel.getDay());
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-7 md:gap-1.5">
      {dias.map((dia) => {
        const k = isoDia(dia);
        const lista = [...(porDia.get(k) ?? [])].sort((a, b) => Number(a.concluida) - Number(b.concluida));
        const ehHoje = mesmoDia(dia, hoje);
        const sel = mesmoDia(dia, diaSel);
        const emCima = soltar.alvo === k;
        return (
          <div
            key={k}
            {...soltar.props(k)}
            className={`group flex md:flex-col gap-2 rounded-xl border p-2 min-w-0 md:min-h-[340px] transition-colors ${
              emCima
                ? "border-accent border-dashed bg-accent-soft"
                : sel
                  ? "border-accent bg-accent-soft"
                  : "border-line"
            }`}
          >
            <button
              type="button"
              onClick={() => aoSelecionar(dia)}
              onDoubleClick={() => aoCriarNoDia(dia)}
              aria-pressed={sel}
              aria-label={`${dia.getDate()} de ${MESES[dia.getMonth()]}`}
              className="flex md:flex-col items-center md:items-start gap-2 md:gap-0.5 shrink-0 w-24 md:w-auto text-left rounded-lg"
            >
              <span className="text-xs font-semibold text-ink-3">{DIAS_SEMANA_CURTO[dia.getDay()]}</span>
              <span
                className={`tabular text-lg font-semibold w-8 h-8 grid place-items-center rounded-full ${
                  ehHoje ? "bg-accent text-accent-ink" : "text-ink"
                }`}
              >
                {dia.getDate()}
              </span>
            </button>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              {lista.map((t) => (
                <ChipTarefa key={t.id} tarefa={t} aoAbrir={aoAbrir} categoria={catPorId.get(t.categoria_id ?? -1)} grande />
              ))}
              {(previstas.get(k) ?? []).map((t) => (
                <ChipTarefa
                  key={`r${t.id}`}
                  tarefa={t}
                  aoAbrir={aoAbrir}
                  categoria={catPorId.get(t.categoria_id ?? -1)}
                  grande
                  prevista
                />
              ))}
              <button
                type="button"
                onClick={() => aoCriarNoDia(dia)}
                aria-label={`Adicionar em ${dia.getDate()} de ${MESES[dia.getMonth()]}`}
                className="md:mt-auto flex items-center justify-center gap-1 rounded-md py-1 text-xs text-ink-3 hover:bg-surface-2 hover:text-ink transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
              >
                <Plus size={14} /> Adicionar
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
