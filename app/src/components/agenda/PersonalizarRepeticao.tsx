import { DiasDaSemana } from "../DiasDaSemana";
import { Campo } from "../ui";
import { textoRepeticao, UNIDADES } from "../../lib/repeticao";
import type { Frequencia, RepeticaoPedida } from "../../lib/types";

/** Intervalo, dias da semana e fim. `fim` vazio ("") é a data que ainda não foi escolhida. */
export function PersonalizarRepeticao({
  valor,
  diaDaData,
  aoMudar,
}: {
  valor: RepeticaoPedida;
  /** Dia da semana do compromisso, marcado ao trocar para semanas. */
  diaDaData: number;
  aoMudar: (r: RepeticaoPedida) => void;
}) {
  const trocarUnidade = (frequencia: Frequencia) =>
    aoMudar({ ...valor, frequencia, dias_semana: frequencia === "semanal" ? [diaDaData] : [] });

  return (
    <div className="space-y-4 rounded-xl border border-line p-4">
      <div className="grid grid-cols-[5.5rem_1fr] gap-3">
        <Campo rotulo="A cada">
          <input
            type="number"
            required
            min={1}
            max={99}
            step={1}
            className="field tabular"
            value={valor.intervalo || ""}
            onChange={(e) => aoMudar({ ...valor, intervalo: Number(e.target.value) })}
          />
        </Campo>
        <Campo rotulo="Unidade">
          <select
            className="field"
            value={valor.frequencia}
            onChange={(e) => trocarUnidade(e.target.value as Frequencia)}
          >
            {(Object.keys(UNIDADES) as Frequencia[]).map((f) => (
              <option key={f} value={f}>
                {UNIDADES[f][valor.intervalo === 1 ? 0 : 1]}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      {valor.frequencia === "semanal" && (
        <DiasDaSemana valor={valor.dias_semana} aoMudar={(dias_semana) => aoMudar({ ...valor, dias_semana })} />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Termina">
          <select
            className="field"
            value={valor.fim === null ? "nunca" : "data"}
            onChange={(e) => aoMudar({ ...valor, fim: e.target.value === "nunca" ? null : "" })}
          >
            <option value="nunca">Nunca</option>
            <option value="data">Em uma data</option>
          </select>
        </Campo>
        {valor.fim !== null && (
          <Campo rotulo="Última data possível">
            <input
              type="date"
              required
              className="field"
              value={valor.fim}
              onChange={(e) => aoMudar({ ...valor, fim: e.target.value })}
            />
          </Campo>
        )}
      </div>

      {valor.intervalo > 0 && (valor.frequencia !== "semanal" || valor.dias_semana.length > 0) && (
        <p aria-live="polite" className="text-sm font-semibold text-ink-2">
          {textoRepeticao(valor)}
        </p>
      )}
    </div>
  );
}
