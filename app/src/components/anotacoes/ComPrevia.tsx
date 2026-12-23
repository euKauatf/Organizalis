import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const LARGURA = 300;
const ALTURA_MAXIMA = 360;
const MARGEM = 12;

type Posicao = { left: number; top?: number; bottom?: number };

function calcular(r: DOMRect): Posicao {
  const largura = window.innerWidth;
  const altura = window.innerHeight;
  const topoLateral = Math.max(8, Math.min(r.top, altura - ALTURA_MAXIMA - 8));
  if (r.right + MARGEM + LARGURA <= largura - 8) return { left: r.right + MARGEM, top: topoLateral };
  if (r.left - MARGEM - LARGURA >= 8) return { left: r.left - MARGEM - LARGURA, top: topoLateral };
  const left = Math.max(8, Math.min(r.left, largura - LARGURA - 8));
  if (r.bottom + MARGEM + ALTURA_MAXIMA <= altura) return { left, top: r.bottom + 8 };
  return { left, bottom: altura - r.top + 8 };
}

export function ComPrevia({
  previa,
  children,
  className = "",
}: {
  previa: () => ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const ancora = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [posicao, setPosicao] = useState<Posicao | null>(null);

  const fechar = () => {
    clearTimeout(timer.current);
    setPosicao(null);
  };

  const agendar = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const caixa = ancora.current?.getBoundingClientRect();
      if (caixa) setPosicao(calcular(caixa));
    }, 450);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!posicao) return;
    const sumir = () => setPosicao(null);
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && setPosicao(null);
    window.addEventListener("scroll", sumir, true);
    window.addEventListener("resize", sumir);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener("scroll", sumir, true);
      window.removeEventListener("resize", sumir);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [posicao]);

  return (
    <div
      ref={ancora}
      className={className}
      onPointerEnter={(e) => e.pointerType === "mouse" && e.buttons === 0 && agendar()}
      onPointerLeave={fechar}
      onPointerDown={fechar}
      onFocus={(e) => e.target.matches("a:focus-visible") && agendar()}
      onBlur={fechar}
    >
      {children}
      {posicao &&
        createPortal(
          <div
            aria-hidden="true"
            className="anim-pop pointer-events-none fixed z-50 overflow-hidden rounded-2xl border border-line bg-surface previa-anotacao"
            style={{ ...posicao, width: LARGURA, maxHeight: ALTURA_MAXIMA }}
          >
            {previa()}
          </div>,
          document.body,
        )}
    </div>
  );
}
