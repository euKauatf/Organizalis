import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { Acao, PontoMenu } from "./acoesItem";

const MARGEM = 8;

export function MenuAcoes({
  rotulo,
  ponto,
  origem,
  acoes,
  aoFechar,
}: {
  rotulo: string;
  ponto: PontoMenu;
  origem: HTMLElement | null;
  acoes: Acao[];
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
    const { offsetWidth: largura, offsetHeight: altura } = el;
    const esquerda = ponto.alinharFim ? ponto.x - largura : ponto.x;
    const cabeEmbaixo = ponto.y + altura + MARGEM <= window.innerHeight;
    const acima = ponto.alinharFim && origem ? origem.getBoundingClientRect().top - altura - 6 : ponto.y - altura;
    el.style.left = `${Math.max(MARGEM, Math.min(esquerda, window.innerWidth - largura - MARGEM))}px`;
    el.style.top = `${Math.max(MARGEM, cabeEmbaixo ? ponto.y : acima)}px`;
    el.style.transformOrigin = `${cabeEmbaixo ? "top" : "bottom"} ${ponto.alinharFim ? "right" : "left"}`;
    el.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [ponto, origem]);

  useEffect(() => {
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!caixa.current?.contains(alvo) && !origem?.contains(alvo)) fechar.current();
    };
    const sair = () => fechar.current();
    document.addEventListener("pointerdown", fora, true);
    window.addEventListener("scroll", sair, true);
    window.addEventListener("resize", sair);
    window.addEventListener("blur", sair);
    return () => {
      document.removeEventListener("pointerdown", fora, true);
      window.removeEventListener("scroll", sair, true);
      window.removeEventListener("resize", sair);
      window.removeEventListener("blur", sair);
    };
  }, [origem]);

  const voltarFoco = () => {
    aoFechar();
    origem?.focus({ preventScroll: true });
  };

  const aoTeclar = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const itens = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"));
    const atual = itens.indexOf(document.activeElement as HTMLElement);
    const destinos: Record<string, number> = {
      ArrowDown: (atual + 1) % itens.length,
      ArrowUp: (atual - 1 + itens.length) % itens.length,
      Home: 0,
      End: itens.length - 1,
    };
    if (e.key in destinos) {
      e.preventDefault();
      itens[destinos[e.key]]?.focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      voltarFoco();
    }
  };

  return createPortal(
    <div
      ref={caixa}
      role="menu"
      aria-label={rotulo}
      onKeyDown={aoTeclar}
      onContextMenu={(e) => e.preventDefault()}
      className="anim-pop fixed z-50 w-max min-w-56 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-1 shadow-soft"
    >
      {acoes.map((acao) => (
        <button
          key={acao.rotulo}
          type="button"
          role="menuitem"
          tabIndex={-1}
          onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
          onClick={() => {
            voltarFoco();
            acao.aoClicar();
          }}
          className={`opcao-menu flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium mouse:min-h-9 ${
            acao.perigo ? "text-bad focus:bg-bad-soft" : "text-ink focus:bg-surface-2"
          }`}
        >
          <span aria-hidden="true" className={acao.perigo ? "" : "text-ink-3"}>
            {acao.icone}
          </span>
          {acao.rotulo}
        </button>
      ))}
    </div>,
    document.body,
  );
}
