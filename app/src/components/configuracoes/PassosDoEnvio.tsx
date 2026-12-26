import { Check, Loader2 } from "lucide-react";
import type { PassoNuvem } from "../../lib/conexao";

export interface PassoComNome {
  id: PassoNuvem;
  rotulo: string;
}

export function PassosDoEnvio({ passos, passo }: { passos: PassoComNome[]; passo: PassoNuvem | null }) {
  const atual = passos.findIndex((p) => p.id === passo);
  return (
    <div className="space-y-5">
      <ol className="space-y-3" aria-live="polite">
        {passos.map(({ id, rotulo }, i) => (
          <li
            key={id}
            aria-current={i === atual ? "step" : undefined}
            className={`flex items-center gap-2.5 text-sm ${i === atual ? "font-semibold text-ink" : "text-ink-3"}`}
          >
            <span className="grid h-5 w-5 shrink-0 place-items-center">
              {i < atual ? (
                <Check size={16} className="text-accent-text" aria-label="Feito:" />
              ) : i === atual ? (
                <Loader2 size={16} className="animate-spin" aria-hidden />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-line" />
              )}
            </span>
            {rotulo}
          </li>
        ))}
      </ol>
      <p className="text-sm text-ink-3">Não feche o app. Até terminar, nada pode ser salvo.</p>
    </div>
  );
}
