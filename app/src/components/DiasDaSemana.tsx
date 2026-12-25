import { DIAS_SEMANA_CURTO } from "../lib/format";
import { usePrefsAgenda } from "../lib/prefsAgenda";

const NOMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Escolha de um ou mais dias. Domingo é 0. */
export function DiasDaSemana({ valor, aoMudar }: { valor: number[]; aoMudar: (dias: number[]) => void }) {
  const [{ comecoSemana }] = usePrefsAgenda();
  const ordem = comecoSemana === "segunda" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];

  const marcar = (dia: number) =>
    aoMudar(valor.includes(dia) ? valor.filter((d) => d !== dia) : [...valor, dia].sort());

  return (
    <div role="group" aria-label="Dias da semana">
      <span className="mb-1.5 block text-sm font-semibold text-ink-2">Nos dias</span>
      <div className="grid grid-cols-7 gap-1">
        {ordem.map((dia) => {
          const marcado = valor.includes(dia);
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
      {valor.length === 0 && <p className="mt-1.5 text-sm text-bad">Escolha ao menos um dia.</p>}
    </div>
  );
}
