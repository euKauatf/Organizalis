import { useState } from "react";
import { MoldeLinhas } from "../layout/Moldes";
import { TarefaItem } from "../TarefaItem";
import { porHorario, type useAgenda } from "../../lib/agenda";
import { capitalizar, isoDia, lerData, MESES, relativo, somarDias } from "../../lib/format";
import type { Categoria, Tarefa } from "../../lib/types";
import { FalhaAoCarregar } from "./FalhaAoCarregar";

const MAX_ITENS = 8;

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
  feitasAgora: ReadonlySet<number>;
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
      return (!t.concluida || feitasAgora.has(t.id)) && dia > inicio && dia <= fim;
    })
    .sort((a, b) => a.data_tarefa.localeCompare(b.data_tarefa) || porHorario(a, b));
  const sobra = proximas.length - MAX_ITENS;

  const grupos = new Map<string, Tarefa[]>();
  (verTudo ? proximas : proximas.slice(0, MAX_ITENS)).forEach((t) => {
    const dia = t.data_tarefa.slice(0, 10);
    grupos.set(dia, [...(grupos.get(dia) ?? []), t]);
  });

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <h2 className="section-title mb-2">Próximos 7 dias</h2>
      {!agenda.pronto && agenda.erro ? (
        <FalhaAoCarregar texto="Não consegui carregar os próximos dias agora." aoTentar={agenda.recarregar} />
      ) : !agenda.pronto ? (
        <MoldeLinhas quantas={3} />
      ) : proximas.length === 0 ? (
        <p className="py-2 text-sm text-ink-3">Nada marcado para os próximos 7 dias.</p>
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
                    key={`${inicio}-${t.id}`}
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
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline md:min-h-9"
            >
              {verTudo ? "Mostrar menos" : `Mostrar mais ${sobra}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
