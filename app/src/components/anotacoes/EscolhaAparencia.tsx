import { useState } from "react";
import { CORES_ANOTACAO, EMOJIS_SUGERIDOS, primeiroEmoji } from "./aparencia";

export function EscolhaIcone({ emoji, aoEscolher }: { emoji: string; aoEscolher: (emoji: string) => void }) {
  const [outro, setOutro] = useState("");
  const digitado = primeiroEmoji(outro);

  const usarOutro = () => {
    if (!digitado) return;
    aoEscolher(digitado);
    setOutro("");
  };

  return (
    <div role="group" aria-label="Ícone">
      <p className="mb-2 text-xs font-semibold text-ink-3">Ícone</p>
      <div className="grid grid-cols-8 gap-0.5">
        {EMOJIS_SUGERIDOS.map((e) => (
          <button
            key={e}
            type="button"
            aria-label={`Usar ${e}`}
            aria-pressed={e === emoji}
            onClick={() => aoEscolher(e)}
            className={`grid h-9 w-full place-items-center rounded-lg text-xl transition-colors hover:bg-surface-2 ${
              e === emoji ? "bg-accent-soft" : ""
            }`}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={outro}
          onChange={(e) => setOutro(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            usarOutro();
          }}
          placeholder="Outro emoji (Win + .)"
          aria-label="Outro emoji"
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          disabled={!digitado}
          onClick={usarOutro}
          className="rounded-lg px-3 text-sm font-semibold text-accent-text transition-colors hover:bg-accent-soft disabled:opacity-40"
        >
          Usar
        </button>
      </div>
    </div>
  );
}

export function EscolhaCor({ cor, aoEscolher }: { cor: string; aoEscolher: (cor: string) => void }) {
  return (
    <div role="group" aria-label="Cor">
      <p className="mb-2 text-xs font-semibold text-ink-3">Cor</p>
      <div className="flex flex-wrap gap-2">
        {CORES_ANOTACAO.map((c) => (
          <button
            key={c.hex}
            type="button"
            aria-label={c.nome}
            title={c.nome}
            aria-pressed={cor === c.hex}
            onClick={() => cor !== c.hex && aoEscolher(c.hex)}
            style={{ "--cor": c.hex } as React.CSSProperties}
            className={`amostra-cor h-8 w-8 rounded-full border border-line transition-transform ${
              cor === c.hex ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "hover:scale-110"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
