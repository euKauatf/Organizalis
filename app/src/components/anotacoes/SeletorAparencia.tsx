import { useEffect, useRef, useState } from "react";
import { CORES_ANOTACAO, EMOJIS_SUGERIDOS, primeiroEmoji } from "./aparencia";

export function SeletorAparencia({
  emoji,
  cor,
  aoMudar,
}: {
  emoji: string;
  cor: string;
  aoMudar: (mudanca: { emoji?: string; cor?: string }) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [outro, setOutro] = useState("");
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  const escolherEmoji = (novo: string) => {
    if (novo && novo !== emoji) aoMudar({ emoji: novo });
    setAberto(false);
    setOutro("");
  };

  return (
    <div ref={caixa} className="relative inline-block">
      <button
        type="button"
        aria-label="Trocar ícone e cor"
        aria-expanded={aberto}
        title="Trocar ícone e cor"
        onClick={() => setAberto((a) => !a)}
        className="grid h-20 w-20 place-items-center rounded-2xl border border-line bg-surface text-5xl shadow-soft transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span aria-hidden="true">{emoji}</span>
      </button>

      {aberto && (
        <div className="anim-pop absolute left-0 top-full z-30 mt-2 w-[300px] max-w-[calc(100vw-3rem)] rounded-2xl border border-line bg-surface p-3 shadow-soft">
          <p className="mb-2 text-xs font-semibold text-ink-3">Ícone</p>
          <div className="grid grid-cols-8 gap-0.5">
            {EMOJIS_SUGERIDOS.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Usar ${e}`}
                aria-pressed={e === emoji}
                onClick={() => escolherEmoji(e)}
                className={`grid h-9 w-full place-items-center rounded-lg text-xl transition-colors hover:bg-surface-2 ${
                  e === emoji ? "bg-accent-soft" : ""
                }`}
              >
                {e}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              escolherEmoji(primeiroEmoji(outro));
            }}
          >
            <input
              type="text"
              value={outro}
              onChange={(e) => setOutro(e.target.value)}
              placeholder="Outro emoji (Win + .)"
              aria-label="Outro emoji"
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!primeiroEmoji(outro)}
              className="rounded-lg px-3 text-sm font-semibold text-accent-text transition-colors hover:bg-accent-soft disabled:opacity-40"
            >
              Usar
            </button>
          </form>

          <p className="mb-2 mt-4 text-xs font-semibold text-ink-3">Cor da capa</p>
          <div className="flex flex-wrap gap-2">
            {CORES_ANOTACAO.map((c) => (
              <button
                key={c.hex}
                type="button"
                aria-label={c.nome}
                aria-pressed={cor === c.hex}
                onClick={() => cor !== c.hex && aoMudar({ cor: c.hex })}
                style={{ backgroundColor: c.hex }}
                className={`h-8 w-8 rounded-full border border-line transition-transform ${
                  cor === c.hex ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "hover:scale-110"
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
