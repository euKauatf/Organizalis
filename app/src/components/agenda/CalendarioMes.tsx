import type { Categoria, Tarefa } from "../../lib/types";
import { CORES_CATEGORIA, useSoltarEmDia } from "../../lib/agenda";
import { isoDia, mesmoDia, MESES, somarDias } from "../../lib/format";
import { diasDaSemana, inicioDaSemana, posicaoNaSemana, type ComecoSemana } from "../../lib/prefsAgenda";
import { ChipTarefa } from "./ChipTarefa";

const MAX_CHIPS = 3;
const MAX_PONTOS = 3;

function descreverDia(dia: Date, quantos: number): string {
  const compromissos = quantos === 0 ? "" : quantos === 1 ? ", 1 compromisso" : `, ${quantos} compromissos`;
  return `${dia.getDate()} de ${MESES[dia.getMonth()]}${compromissos}`;
}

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
  comecoSemana,
}: {
  mesVisivel: Date;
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

  const primeiro = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth(), 1);
  const inicioGrade = inicioDaSemana(primeiro, comecoSemana);
  const diasNoMes = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + 1, 0).getDate();
  const semanas = Math.ceil((posicaoNaSemana(primeiro, comecoSemana) + diasNoMes) / 7);
  const celulas = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicioGrade, i));

  const corDoPonto = (t: Tarefa, dia: Date) => {
    if (dia < hoje && !t.concluida) return "var(--bad)";
    const categoria = catPorId.get(t.categoria_id ?? -1);
    return categoria ? CORES_CATEGORIA[categoria.cor].hex : "var(--gold)";
  };

  return (
    <>
      <div className="mb-1 grid grid-cols-7 text-center text-xs font-semibold text-ink-3 @min-[540px]:mb-2">
        {diasDaSemana(comecoSemana).map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 @min-[540px]:overflow-hidden @min-[540px]:rounded-xl @min-[540px]:border @min-[540px]:border-line">
        {celulas.map((dia) => {
          const k = isoDia(dia);
          const lista = [...(porDia.get(k) ?? [])].sort((a, b) => Number(a.concluida) - Number(b.concluida));
          const repeticoes = previstas.get(k) ?? [];
          const total = lista.length + repeticoes.length;
          const cabem = total > MAX_CHIPS ? MAX_CHIPS - 1 : MAX_CHIPS;
          const visiveis = lista.slice(0, cabem);
          const repeticoesVisiveis = repeticoes.slice(0, cabem - visiveis.length);
          const escondidos = total - visiveis.length - repeticoesVisiveis.length;
          const tamanho = total <= 2 ? "bloco" : "linha";
          const pontos = [...lista.filter((t) => !t.concluida), ...repeticoes].slice(0, MAX_PONTOS);
          const foraDoMes = dia.getMonth() !== mesVisivel.getMonth();
          const ehHoje = mesmoDia(dia, hoje);
          const sel = mesmoDia(dia, diaSel);
          return (
            <div
              key={k}
              {...soltar.props(k)}
              className={`relative flex min-w-0 flex-col transition-colors @min-[540px]:min-h-[104px] @min-[540px]:border-r @min-[540px]:border-b @min-[540px]:border-line @min-[540px]:p-1 @min-[540px]:nth-[7n]:border-r-0 @min-[540px]:nth-last-[-n+7]:border-b-0 ${
                soltar.alvo === k
                  ? "bg-accent-soft outline-2 -outline-offset-2 outline-dashed outline-accent"
                  : sel
                    ? "@min-[540px]:bg-accent-soft"
                    : foraDoMes
                      ? "@min-[540px]:bg-surface-2/50 @min-[540px]:hover:bg-surface-2"
                      : "@min-[540px]:hover:bg-surface-2/60"
              }`}
            >
              <button
                type="button"
                onClick={() => aoSelecionar(dia)}
                onDoubleClick={() => aoCriarNoDia(dia)}
                aria-label={descreverDia(dia, total)}
                aria-pressed={sel}
                aria-current={ehHoje ? "date" : undefined}
                className="flex h-[2.875rem] w-full items-start justify-center rounded-lg pt-0.5 after:absolute after:inset-0 focus-visible:-outline-offset-2! @min-[540px]:h-auto @min-[540px]:justify-start @min-[540px]:pt-0"
              >
                <span
                  className={`tabular grid h-8 w-8 place-items-center rounded-full text-sm @min-[540px]:h-7 @min-[540px]:w-7 ${
                    ehHoje
                      ? "bg-accent font-semibold text-accent-ink"
                      : foraDoMes
                        ? "text-ink-3"
                        : "font-semibold text-ink"
                  } ${
                    sel
                      ? ehHoje
                        ? "ring-2 ring-accent ring-offset-2 ring-offset-surface @min-[540px]:ring-0 @min-[540px]:ring-offset-0"
                        : "bg-accent-soft text-accent-text! @min-[540px]:bg-transparent"
                      : ""
                  }`}
                >
                  {dia.getDate()}
                </span>
              </button>

              <div
                className={`mt-0.5 hidden w-full min-w-0 flex-col gap-0.5 @min-[540px]:flex ${foraDoMes ? "opacity-70" : ""}`}
              >
                {visiveis.map((t) => (
                  <ChipTarefa
                    key={t.id}
                    tarefa={t}
                    hoje={hoje}
                    aoAbrir={aoAbrir}
                    categoria={catPorId.get(t.categoria_id ?? -1)}
                    tamanho={tamanho}
                  />
                ))}
                {repeticoesVisiveis.map((t) => (
                  <ChipTarefa
                    key={t.id}
                    tarefa={t}
                    hoje={hoje}
                    aoAbrir={aoAbrir}
                    categoria={catPorId.get(t.categoria_id ?? -1)}
                    tamanho={tamanho}
                    prevista
                  />
                ))}
                {escondidos > 0 && <span className="px-1.5 text-micro font-medium text-ink-2">mais {escondidos}</span>}
              </div>

              {pontos.length > 0 && (
                <span aria-hidden className="absolute inset-x-0 bottom-0.5 flex justify-center gap-1 @min-[540px]:hidden">
                  {pontos.map((t, i) => (
                    <span
                      key={`${t.id}-${i}`}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: corDoPonto(t, dia) }}
                    />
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
