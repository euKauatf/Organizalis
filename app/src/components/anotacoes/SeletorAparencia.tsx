import { useEffect, useRef, useState } from "react";
import { EscolhaCor, EscolhaIcone } from "./EscolhaAparencia";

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
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative inline-block">
      <button
        ref={botao}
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
        <div className="anim-pop absolute left-0 top-full z-30 mt-2 w-[300px] max-w-[calc(100vw-3rem)] space-y-4 rounded-2xl border border-line bg-surface p-3 shadow-soft">
          <EscolhaIcone
            emoji={emoji}
            aoEscolher={(novo) => {
              if (novo !== emoji) aoMudar({ emoji: novo });
              setAberto(false);
              botao.current?.focus();
            }}
          />
          <EscolhaCor cor={cor} aoEscolher={(nova) => aoMudar({ cor: nova })} />
        </div>
      )}
    </div>
  );
}
