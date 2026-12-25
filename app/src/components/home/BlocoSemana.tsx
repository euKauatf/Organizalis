import { useState } from "react";
import { Repeat } from "lucide-react";
import { MoldeLinhas } from "../layout/Moldes";
import { TarefaItem } from "../TarefaItem";
import { porHorario, type useAgenda } from "../../lib/agenda";
import { capitalizar, isoDia, lerData, MESES, relativo, somarDias } from "../../lib/format";
import { textoRepeticao } from "../../lib/repeticao";
import type { Categoria, Tarefa } from "../../lib/types";
import { chaveDe } from "./compromissos";
import { FalhaAoCarregar } from "./FalhaAoCarregar";

const MAX_ITENS = 8;
const VEZES_NA_ROTINA = 4;

function separarRotina(proximas: Tarefa[]) {
  const vezes = new Map<number, Tarefa[]>();
  for (const t of proximas) {
    if (t.serie_id === null || t.concluida || t.alterada) continue;
    vezes.set(t.serie_id, [...(vezes.get(t.serie_id) ?? []), t]);
  }
  const series = [...vezes.values()].filter((lista) => lista.length >= VEZES_NA_ROTINA);
  const naRotina = new Set(series.flat());
  return {
    rotina: series.map((lista) => lista[0]).sort(porHorario),
    marcados: proximas.filter((t) => !naRotina.has(t)),
  };
}

export function BlocoSemana({
  hoje,
  agenda,
  categoriaDe,
  feitasAgora,
  aoAlternar,
  aoEditar,
  aoApagar,
  aoVerDetalhes,
}: {
  hoje: Date;
  agenda: ReturnType<typeof useAgenda>;
  categoriaDe: (t: Tarefa) => Categoria | null;
  feitasAgora: ReadonlySet<string>;
  aoAlternar: (t: Tarefa) => void;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => void;
  aoVerDetalhes: (t: Tarefa) => void;
}) {
  const [verTudo, setVerTudo] = useState(false);
  const inicio = isoDia(hoje);
  const fim = isoDia(somarDias(hoje, 7));
  const proximas = agenda.tarefas
    .filter((t) => {
      const dia = t.data_tarefa.slice(0, 10);
      return (!t.concluida || feitasAgora.has(chaveDe(t))) && dia > inicio && dia <= fim;
    })
    .sort((a, b) => a.data_tarefa.localeCompare(b.data_tarefa) || porHorario(a, b));
  const { rotina, marcados } = separarRotina(proximas);
  const sobra = marcados.length - MAX_ITENS;

  const grupos = new Map<string, Tarefa[]>();
  (verTudo ? marcados : marcados.slice(0, MAX_ITENS)).forEach((t) => {
    const dia = t.data_tarefa.slice(0, 10);
    grupos.set(dia, [...(grupos.get(dia) ?? []), t]);
  });

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <h2 className="section-title mb-2">Próximos 7 dias</h2>
      {agenda.erro && (
        <FalhaAoCarregar
          texto={agenda.pronto ? "Esta lista pode estar incompleta." : "Não consegui carregar os próximos dias agora."}
          aoTentar={agenda.recarregar}
        />
      )}
      {!agenda.pronto ? (
        !agenda.erro && <MoldeLinhas quantas={3} />
      ) : proximas.length === 0 ? (
        !agenda.erro && <p className="py-2 text-sm text-ink-3">Nada marcado para os próximos 7 dias.</p>
      ) : (
        <div className="anim-fade space-y-4">
          {[...grupos.entries()].map(([dia, lista]) => (
            <div key={dia} className="grid gap-x-4 @md:grid-cols-[110px_minmax(0,1fr)]">
              <p className="pt-2.5 text-sm font-semibold text-ink-2">
                {capitalizar(relativo(dia))}
                <span className="block text-xs font-normal text-ink-3">
                  {lerData(dia).getDate()} de {MESES[lerData(dia).getMonth()]}
                </span>
              </p>
              <ul className="divide-y divide-line">
                {lista.map((t) => (
                  <TarefaItem
                    key={`${inicio}-${chaveDe(t)}`}
                    tarefa={t}
                    categoria={categoriaDe(t)}
                    aoAlternar={aoAlternar}
                    aoEditar={aoEditar}
                    aoApagar={aoApagar}
                    aoVerDetalhes={aoVerDetalhes}
                  />
                ))}
              </ul>
            </div>
          ))}
          {sobra > 0 && (
            <button
              type="button"
              aria-expanded={verTudo}
              onClick={() => setVerTudo((v) => !v)}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-9"
            >
              {verTudo ? "Mostrar menos" : `Mostrar mais ${sobra}`}
            </button>
          )}
          {rotina.length > 0 && (
            <div className="grid gap-x-4 @md:grid-cols-[110px_minmax(0,1fr)]">
              <h3 className="pt-2.5 text-sm font-semibold text-ink-2">Rotina</h3>
              <ul>
                {rotina.map((t) => (
                  <li key={t.serie_id}>
                    <button
                      type="button"
                      onClick={() => aoVerDetalhes(t)}
                      className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-surface-2 md:min-h-10"
                    >
                      <Repeat size={14} className="shrink-0 text-ink-3" aria-hidden />
                      <span className="min-w-0 truncate font-medium text-ink">{t.titulo}</span>
                      <span className="ml-auto shrink-0 text-ink-3 tabular">
                        {t.repeticao && textoRepeticao({ ...t.repeticao, fim: null })}
                        {t.hora_inicio && `, ${t.hora_inicio.slice(0, 5)}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
