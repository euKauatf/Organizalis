import { Plus } from "lucide-react";
import type { Categoria, Tarefa } from "../../lib/types";
import { useSoltarEmDia } from "../../lib/agenda";
import { DIAS_SEMANA_CURTO, isoDia, mesmoDia, MESES, somarDias } from "../../lib/format";
import { inicioDaSemana, type ComecoSemana } from "../../lib/prefsAgenda";
import { ChipTarefa } from "./ChipTarefa";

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
  comecoSemana,
}: {
  diaSel: Date;
  hoje: Date;
  porDia: Map<string, Tarefa[]>;
  aoSelecionar: (d: Date) => void;
  aoCriarNoDia: (d: Date) => void;
  aoAbrir: (t: Tarefa) => void;
  aoSoltar: (id: number, dia: string) => void;
  previstas: Map<string, Tarefa[]>;
  catPorId: Map<number, Categoria>;
  comecoSemana: ComecoSemana;
}) {
  const soltar = useSoltarEmDia(aoSoltar);
  const inicio = inicioDaSemana(diaSel, comecoSemana);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));

  return (
    <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-xl border border-line @min-[660px]:grid-cols-7 @min-[660px]:divide-x @min-[660px]:divide-y-0">
      {dias.map((dia) => {
        const k = isoDia(dia);
        const lista = [...(porDia.get(k) ?? [])].sort((a, b) => Number(a.concluida) - Number(b.concluida));
        const ehHoje = mesmoDia(dia, hoje);
        const sel = mesmoDia(dia, diaSel);
        return (
          <div
            key={k}
            {...soltar.props(k)}
            className={`flex min-w-0 items-start gap-2 p-2 transition-colors @min-[660px]:min-h-[380px] @min-[660px]:flex-col @min-[660px]:items-stretch @min-[660px]:p-1.5 ${
              soltar.alvo === k
                ? "bg-accent-soft outline-2 -outline-offset-2 outline-dashed outline-accent"
                : sel
                  ? "bg-accent-soft"
                  : ""
            }`}
          >
            <button
              type="button"
              onClick={() => aoSelecionar(dia)}
              onDoubleClick={() => aoCriarNoDia(dia)}
              aria-pressed={sel}
              aria-current={ehHoje ? "date" : undefined}
              aria-label={`${dia.getDate()} de ${MESES[dia.getMonth()]}`}
              className="flex min-h-11 w-[4.75rem] shrink-0 items-center justify-between gap-1 rounded-lg px-1 @min-[660px]:w-auto @min-[660px]:flex-col @min-[660px]:justify-center"
            >
              <span className="text-xs font-semibold text-ink-3">{DIAS_SEMANA_CURTO[dia.getDay()]}</span>
              <span
                className={`tabular grid h-9 w-9 place-items-center rounded-full text-lg font-semibold ${
                  ehHoje ? "bg-accent text-accent-ink" : "text-ink"
                }`}
              >
                {dia.getDate()}
              </span>
            </button>

            <div className="flex min-w-0 flex-1 flex-col gap-1 self-center @min-[660px]:self-stretch">
              {lista.map((t) => (
                <ChipTarefa
                  key={t.id}
                  tarefa={t}
                  hoje={hoje}
                  aoAbrir={aoAbrir}
                  categoria={catPorId.get(t.categoria_id ?? -1)}
                  tamanho="semana"
                />
              ))}
              {(previstas.get(k) ?? []).map((t) => (
                <ChipTarefa
                  key={t.id}
                  tarefa={t}
                  hoje={hoje}
                  aoAbrir={aoAbrir}
                  categoria={catPorId.get(t.categoria_id ?? -1)}
                  tamanho="semana"
                  prevista
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => aoCriarNoDia(dia)}
              aria-label={`Adicionar em ${dia.getDate()} de ${MESES[dia.getMonth()]}`}
              title="Adicionar neste dia"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink @min-[660px]:h-8 @min-[660px]:w-full"
            >
              <Plus size={17} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
