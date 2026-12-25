import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, PenLine } from "lucide-react";

const MARGEM = 8;
const DISTANCIA = 6;

export function BalaoLink({
  ancora,
  aoAbrir,
  aoEditar,
  aoFechar,
}: {
  ancora: HTMLAnchorElement;
  aoAbrir: () => void;
  aoEditar: () => void;
  aoFechar: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);

  useEffect(() => {
    fechar.current = aoFechar;
  });

  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const { left, top, bottom } = ancora.getClientRects()[0] ?? ancora.getBoundingClientRect();
    const { offsetWidth: largura, offsetHeight: altura } = el;
    const cabeEmbaixo = bottom + DISTANCIA + altura + MARGEM <= window.innerHeight;
    el.style.left = `${Math.max(MARGEM, Math.min(left, window.innerWidth - largura - MARGEM))}px`;
    el.style.top = `${cabeEmbaixo ? bottom + DISTANCIA : Math.max(MARGEM, top - altura - DISTANCIA)}px`;
  }, [ancora]);

  useEffect(() => {
    const sair = () => fechar.current();
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) sair();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault();
      sair();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    window.addEventListener("scroll", sair, true);
    window.addEventListener("resize", sair);
    return () => {
      document.removeEventListener("pointerdown", fora, true);
      document.removeEventListener("keydown", tecla, true);
      window.removeEventListener("scroll", sair, true);
      window.removeEventListener("resize", sair);
    };
  }, []);

  const endereco = ancora.href.replace(/^(https?:\/\/|mailto:|tel:)/, "").replace(/\/$/, "");

  return createPortal(
    <div
      ref={caixa}
      role="group"
      aria-label="Link"
      onMouseDown={(e) => e.preventDefault()}
      className="anim-pop fixed z-50 flex max-w-[min(22rem,calc(100vw-1rem))] items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-soft"
    >
      <button
        type="button"
        title={`Abrir ${ancora.href}`}
        onClick={aoAbrir}
        className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-accent-text transition-colors hover:bg-surface-2 mouse:min-h-9"
      >
        <ExternalLink size={15} className="shrink-0" />
        <span className="sr-only">Abrir </span>
        <span className="truncate">{endereco}</span>
      </button>
      <button
        type="button"
        aria-label="Editar o link"
        title="Editar o link"
        onClick={aoEditar}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink mouse:h-9 mouse:w-9"
      >
        <PenLine size={15} />
      </button>
    </div>,
    document.body,
  );
}
