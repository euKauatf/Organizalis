import { useRef, type KeyboardEvent, type PointerEvent } from "react";

const SETAS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const limitar = (valor: number) => Math.round(Math.min(100, Math.max(0, valor)));

export function PontoDaImagem({
  src,
  alt,
  x,
  y,
  descritoPor,
  aoMudar,
}: {
  src: string;
  alt: string;
  x: number;
  y: number;
  descritoPor: string;
  aoMudar: (x: number, y: number) => void;
}) {
  const ponto = useRef<HTMLButtonElement>(null);

  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    aoMudar(limitar(((e.clientX - r.left) / r.width) * 100), limitar(((e.clientY - r.top) / r.height) * 100));
  };

  const aoTeclar = (e: KeyboardEvent) => {
    const seta = SETAS[e.key];
    if (!seta) return;
    e.preventDefault();
    const passo = e.shiftKey ? 10 : 2;
    aoMudar(limitar(x + seta[0] * passo), limitar(y + seta[1] * passo));
  };

  return (
    <div className="flex justify-center rounded-xl bg-surface-2 p-3">
      <div
        className="relative cursor-crosshair touch-none select-none"
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          ponto.current?.focus({ preventScroll: true });
          mover(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && mover(e)}
      >
        <img src={src} alt={alt} draggable={false} className="block max-h-[38dvh] w-auto max-w-full rounded-lg" />
        <button
          ref={ponto}
          type="button"
          role="slider"
          aria-label="Ponto principal"
          aria-describedby={descritoPor}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={x}
          aria-valuetext={`${x}% a partir da esquerda, ${y}% a partir do topo`}
          onKeyDown={aoTeclar}
          style={{ left: `${x}%`, top: `${y}%` }}
          className="ponto-enquadre absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full"
        />
      </div>
    </div>
  );
}
