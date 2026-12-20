import type { Categoria, Tarefa } from "../../lib/types";
import { useSoltarEmDia } from "../../lib/agenda";
import { DIAS_SEMANA_CURTO, isoDia, mesmoDia, MESES, somarDias } from "../../lib/format";
import { ChipTarefa } from "./ChipTarefa";

const MAX_CHIPS = 3;

export function CalendarioMes({
  mesVisivel,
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
  mesVisivel: Date;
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

  // Grade do mês sempre com semanas completas
  const primeiro = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth(), 1);
  const inicioGrade = somarDias(primeiro, -primeiro.getDay());
  const diasNoMes = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + 1, 0).getDate();
  const semanas = Math.ceil((primeiro.getDay() + diasNoMes) / 7);
  const celulas = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicioGrade, i));

  return (
    <>
      <div className="grid grid-cols-7 text-center text-xs font-semibold text-ink-3 mb-2">
        {DIAS_SEMANA_CURTO.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {celulas.map((dia) => {
          const k = isoDia(dia);
          const lista = [...(porDia.get(k) ?? [])].sort((a, b) => Number(a.concluida) - Number(b.concluida));
          const repeticoes = previstas.get(k) ?? [];
          const vagas = Math.max(0, MAX_CHIPS - lista.length);
          const escondidos = Math.max(0, lista.length - MAX_CHIPS) + Math.max(0, repeticoes.length - vagas);
          const foraDoMes = dia.getMonth() !== mesVisivel.getMonth();
          const ehHoje = mesmoDia(dia, hoje);
          const sel = mesmoDia(dia, diaSel);
          const abertas = lista.filter((t) => !t.concluida);
          const emCima = soltar.alvo === k;
          return (
            <div
              key={k}
              role="button"
              tabIndex={0}
              onClick={() => aoSelecionar(dia)}
              onDoubleClick={() => aoCriarNoDia(dia)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return; // Enter num compromisso abre o compromisso
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  aoSelecionar(dia);
                }
              }}
              {...soltar.props(k)}
              aria-label={`${dia.getDate()} de ${MESES[dia.getMonth()]}${lista.length ? `, ${lista.length} compromisso(s)` : ""}`}
              aria-pressed={sel}
              className={`relative text-left rounded-xl p-1.5 sm:p-2 min-h-14 sm:min-h-[96px] flex flex-col min-w-0 cursor-pointer transition-colors border outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                emCima
                  ? "border-accent border-dashed bg-accent-soft"
                  : sel
                    ? "border-transparent bg-accent-soft"
                    : "border-transparent hover:bg-surface-2"
              } ${foraDoMes && !emCima ? "opacity-40" : ""}`}
            >
              <span
                className={`tabular text-sm font-semibold w-7 h-7 grid place-items-center rounded-full ${
                  ehHoje ? "bg-accent text-accent-ink" : "text-ink"
                }`}
              >
                {dia.getDate()}
              </span>
              {/* Títulos no desktop, pontinhos no celular */}
              <span className="hidden sm:flex flex-col gap-0.5 mt-1 w-full min-w-0">
                {lista.slice(0, MAX_CHIPS).map((t) => (
                  <ChipTarefa key={t.id} tarefa={t} aoAbrir={aoAbrir} categoria={catPorId.get(t.categoria_id ?? -1)} />
                ))}
                {repeticoes.slice(0, vagas).map((t) => (
                  <ChipTarefa
                    key={`r${t.id}`}
                    tarefa={t}
                    aoAbrir={aoAbrir}
                    categoria={catPorId.get(t.categoria_id ?? -1)}
                    prevista
                  />
                ))}
                {escondidos > 0 && <span className="text-[11px] text-ink-3 px-1">+{escondidos} mais</span>}
              </span>
              {abertas.length > 0 && (
                <span className="sm:hidden absolute bottom-1.5 left-1/2 -translate-x-1/2 flex gap-0.5">
                  {abertas.slice(0, 3).map((t) => (
                    <span key={t.id} className="w-1 h-1 rounded-full bg-gold" />
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
