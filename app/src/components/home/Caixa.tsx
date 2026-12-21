import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { ArrowLeftRight, X } from "lucide-react";

type Evento = ReactPointerEvent<HTMLElement>;

interface Props {
  id: string;
  rotulo: string;
  cs: number;
  rs: number;
  cx: number;
  ry: number;
  semMoldura: boolean;
  editando: boolean;
  arrastando: boolean;
  redimensionando: boolean;
  segurar?: boolean;
  onArrastarDown: (e: Evento) => void;
  onAlcaDown: (e: Evento) => void;
  rotuloRemover?: string;
  onTrocar?: () => void;
  onRemover: () => void;
  children: ReactNode;
}

const ferramenta =
  "grid h-6 w-6 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink";

export function Caixa({
  id,
  rotulo,
  cs,
  rs,
  cx,
  ry,
  semMoldura,
  editando,
  arrastando,
  redimensionando,
  segurar = false,
  onArrastarDown,
  onAlcaDown,
  rotuloRemover = "Remover moldura",
  onTrocar,
  onRemover,
  children,
}: Props) {
  const compacta = rs <= 1;

  const classes = [
    "caixa",
    semMoldura ? "" : "rounded-2xl border border-line bg-surface p-5 shadow-soft sm:p-6",
    editando && !compacta && !semMoldura ? "!pt-12" : "",
    editando ? "select-none outline-1 outline-dashed outline-offset-2 outline-line cursor-grab md:touch-none" : "",
    arrastando ? "opacity-40" : "",
  ].join(" ");

  return (
    <article
      data-moldura={id}
      aria-label={rotulo}
      onPointerDown={editando || segurar ? onArrastarDown : undefined}
      style={{ "--cs": cs, "--rs": rs, "--cx": cx, "--ry": ry } as CSSProperties}
      className={classes}
    >
      {editando && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute z-10 flex items-center gap-0.5 rounded-lg border border-line bg-surface/95 p-0.5 shadow-soft backdrop-blur ${
            compacta ? "right-1 top-1" : "right-3 top-3"
          }`}
        >
          {onTrocar && (
            <button
              type="button"
              onClick={onTrocar}
              aria-label={`Trocar o conteúdo de ${rotulo}`}
              title="Trocar o conteúdo"
              className={ferramenta}
            >
              <ArrowLeftRight size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={onRemover}
            aria-label={`Remover ${rotulo}`}
            title={rotuloRemover}
            className={`${ferramenta} hover:!text-bad`}
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className={`caixa-corpo flex min-h-0 flex-1 flex-col ${editando ? "pointer-events-none" : ""}`}>
        {children}
      </div>

      {redimensionando && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-md bg-ink px-2 py-0.5 text-xs font-semibold tabular text-bg shadow-lg">
          {cs} × {rs}
        </span>
      )}

      {(editando || segurar) && (
        <button
          type="button"
          onPointerDown={onAlcaDown}
          aria-label={`Redimensionar ${rotulo}`}
          title="Puxar para redimensionar"
          className={`absolute z-10 hidden cursor-nwse-resize touch-none place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-accent-text md:grid ${
            segurar && !editando ? "alca-sempre" : ""
          } ${compacta ? "bottom-0.5 right-0.5 h-5 w-5" : "bottom-1.5 right-1.5 h-6 w-6"}`}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
            <path d="M11 1 1 11M11 6 6 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </article>
  );
}
