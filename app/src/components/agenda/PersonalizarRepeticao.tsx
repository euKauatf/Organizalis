import { Campo } from "../ui";
import { DIAS_SEMANA_CURTO } from "../../lib/format";
import { usePrefsAgenda } from "../../lib/prefsAgenda";
import { textoRepeticao, UNIDADES } from "../../lib/repeticao";
import type { Frequencia, RepeticaoPedida } from "../../lib/types";

const NOMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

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
  const [{ comecoSemana }] = usePrefsAgenda();
  const ordem = comecoSemana === "segunda" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];

  const trocarUnidade = (frequencia: Frequencia) =>
    aoMudar({ ...valor, frequencia, dias_semana: frequencia === "semanal" ? [diaDaData] : [] });

  const marcar = (dia: number) =>
    aoMudar({
      ...valor,
      dias_semana: valor.dias_semana.includes(dia)
        ? valor.dias_semana.filter((d) => d !== dia)
        : [...valor.dias_semana, dia].sort(),
    });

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
        <div role="group" aria-label="Dias da semana">
          <span className="mb-1.5 block text-sm font-semibold text-ink-2">Nos dias</span>
          <div className="grid grid-cols-7 gap-1">
            {ordem.map((dia) => {
              const marcado = valor.dias_semana.includes(dia);
              return (
                <button
                  key={dia}
                  type="button"
                  aria-pressed={marcado}
                  aria-label={NOMES[dia]}
                  onClick={() => marcar(dia)}
                  className={`min-h-10 rounded-lg border text-sm font-medium transition-colors ${
                    marcado ? "border-accent bg-accent-soft text-ink" : "border-line text-ink-2 hover:bg-surface-2"
                  }`}
                >
                  {DIAS_SEMANA_CURTO[dia]}
                </button>
              );
            })}
          </div>
          {valor.dias_semana.length === 0 && <p className="mt-1.5 text-sm text-bad">Escolha ao menos um dia.</p>}
        </div>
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
