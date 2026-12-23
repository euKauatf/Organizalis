import { useLayoutEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

type Evento = ReactPointerEvent<HTMLElement>;

interface Props {
  id: string;
  rotulo: string;
  cs: number;
  rs: number;
  linhas: number;
  auto: boolean;
  meia?: boolean;
  recebendo?: boolean;
  destaque?: boolean;
  aoMedir?: (id: string, altura: number) => void;
  cx: number;
  ry: number;
  semMoldura: boolean;
  editando: boolean;
  arrastando: boolean;
  redimensionando: boolean;
  segurar?: boolean;
  onArrastarDown: (e: Evento) => void;
  onAlcaDown: (e: Evento) => void;
  onPegaDown: (e: Evento) => void;
  ajustando?: boolean;
  onAjustar?: () => void;
  children: ReactNode;
}

export function Caixa({
  id,
  rotulo,
  cs,
  rs,
  linhas,
  auto,
  meia = false,
  recebendo = false,
  destaque = false,
  aoMedir,
  cx,
  ry,
  semMoldura,
  editando,
  arrastando,
  redimensionando,
  segurar = false,
  onArrastarDown,
  onAlcaDown,
  onPegaDown,
  ajustando = false,
  onAjustar,
  children,
}: Props) {
  const caixaRef = useRef<HTMLElement>(null);
  const compacta = linhas <= 1;

  useLayoutEffect(() => {
    const el = caixaRef.current;
    if (!el || !aoMedir) return;
    const medir = () => aoMedir(id, el.offsetHeight);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el, { box: "border-box" });
    return () => observador.disconnect();
  }, [id, aoMedir]);

  const classes = [
    "caixa",
    auto ? "caixa-auto" : "",
    meia ? "caixa-meia" : "",
    recebendo ? "caixa-recebe" : "",
    destaque || ajustando ? "caixa-destaque" : "",
    semMoldura ? "" : "rounded-2xl border border-line bg-surface p-5 shadow-soft sm:p-6",
    editando && !compacta && !semMoldura ? "!pt-12" : "",
    editando ? "select-none outline-1 outline-dashed outline-offset-2 outline-line cursor-grab" : "",
    arrastando ? "opacity-40" : "",
  ].join(" ");

  return (
    <article
      ref={caixaRef}
      data-moldura={id}
      aria-label={rotulo}
      onPointerDown={editando ? (e) => e.pointerType !== "touch" && onArrastarDown(e) : segurar ? onArrastarDown : undefined}
      style={{ "--cs": cs, "--rs": rs, "--cx": cx, "--ry": ry } as CSSProperties}
      className={classes}
    >
      {onAjustar && (
        <button
          type="button"
          data-pega
          onPointerDown={(e) => {
            e.stopPropagation();
            onPegaDown(e);
          }}
          onClick={onAjustar}
          aria-label={`Ajustar ${rotulo}`}
          aria-haspopup="dialog"
          aria-expanded={ajustando}
          title="Arraste para mover ou clique para ajustar"
          className={`absolute z-10 grid cursor-grab touch-none place-items-center text-ink-2 transition-colors hover:text-ink focus-visible:-outline-offset-2! ${
            editando
              ? `h-11 w-11 rounded-xl border border-line bg-surface shadow-soft lg:h-9 lg:w-9 ${
                  compacta ? "right-1.5 top-1/2 -translate-y-1/2 lg:right-8" : "right-2 top-2"
                }`
              : compacta
                ? "so-no-mouse -top-2.5 right-2 h-5 w-8 rounded-md border border-line"
                : "so-no-mouse right-1 top-0 h-6 w-8 rounded-md"
          }`}
        >
          <GripVertical size={16} className={editando ? "" : "rotate-90"} />
        </button>
      )}

      <div inert={editando} className={`caixa-corpo flex min-h-0 flex-1 flex-col ${editando ? "pointer-events-none" : ""}`}>
        {children}
      </div>

      {redimensionando && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-md bg-ink px-2 py-0.5 text-xs font-semibold tabular text-bg shadow-lg">
          {cs} × {auto ? "auto" : linhas}
        </span>
      )}

      {(editando || segurar || (onAjustar && !compacta)) && (
        <button
          type="button"
          tabIndex={onAjustar ? -1 : undefined}
          aria-hidden={onAjustar ? true : undefined}
          onPointerDown={onAlcaDown}
          aria-label={`Redimensionar ${rotulo}`}
          title="Puxar para redimensionar"
          className={`absolute z-10 hidden cursor-nwse-resize touch-none place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-accent-text lg:grid ${
            editando ? "" : segurar ? "alca-sempre" : "so-no-mouse"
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
