import { StickyNote } from "lucide-react";
import { useAtalhoNotas } from "../../lib/hooks";
import { contarComTexto } from "./notas";
import { useNotasRapidas } from "./useNotasRapidas";

export function BotaoNotas({ className, comRotulo = false }: { className: string; comRotulo?: boolean }) {
  const { estado, alternar, desktop } = useNotasRapidas();
  const { texto: atalho } = useAtalhoNotas();
  const quantas = contarComTexto(estado.notas);
  const guardadas = quantas > 0 ? `, ${quantas} ${quantas === 1 ? "guardada" : "guardadas"}` : "";

  return (
    <button
      type="button"
      onClick={alternar}
      aria-expanded={desktop ? undefined : estado.aberta}
      aria-label={`Notas rápidas${guardadas}`}
      title={`Notas rápidas (${atalho})`}
      className={className}
    >
      <span className="relative">
        <StickyNote size={18} />
        {quantas > 0 && !comRotulo && (
          <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-micro leading-none font-bold text-accent-ink">
            {quantas}
          </span>
        )}
      </span>
      {comRotulo && (
        <>
          <span>Notas rápidas</span>
          {quantas > 0 && (
            <span className="ml-auto rounded-full bg-accent-soft px-2 text-xs font-semibold text-accent-text tabular">
              {quantas}
            </span>
          )}
        </>
      )}
    </button>
  );
}
