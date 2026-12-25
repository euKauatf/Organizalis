import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { EstadoMenu } from "./menuBarra";

const LARGURA = 288;
const ALTURA_MAXIMA = 340;
const DISTANCIA = 8;
const MARGEM = 8;

function areaVisivel() {
  const vista = window.visualViewport;
  const topo = vista?.offsetTop ?? 0;
  return { topo, base: topo + (vista?.height ?? window.innerHeight) };
}

export function MenuComandos({ estado }: { estado: EstadoMenu | null }) {
  const [, setQuadro] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const indice = estado?.indice ?? 0;

  useEffect(() => {
    lista.current?.querySelector("[aria-selected='true']")?.scrollIntoView({ block: "nearest" });
  }, [indice]);

  useEffect(() => {
    if (!estado) return;
    const redesenhar = () => setQuadro((q) => q + 1);
    window.addEventListener("scroll", redesenhar, true);
    window.addEventListener("resize", redesenhar);
    window.visualViewport?.addEventListener("resize", redesenhar);
    window.visualViewport?.addEventListener("scroll", redesenhar);
    return () => {
      window.removeEventListener("scroll", redesenhar, true);
      window.removeEventListener("resize", redesenhar);
      window.visualViewport?.removeEventListener("resize", redesenhar);
      window.visualViewport?.removeEventListener("scroll", redesenhar);
    };
  }, [estado]);

  if (!estado) return null;
  const r = estado.retangulo();
  if (!r) return null;

  const { topo, base } = areaVisivel();
  const espacoAbaixo = base - r.bottom - DISTANCIA - MARGEM;
  const espacoAcima = r.top - topo - DISTANCIA - MARGEM;
  const abaixo = espacoAbaixo >= ALTURA_MAXIMA || espacoAbaixo >= espacoAcima;
  const esquerda = Math.max(8, Math.min(r.left, window.innerWidth - LARGURA - 8));

  return createPortal(
    <div
      ref={lista}
      role="listbox"
      aria-label="Blocos"
      className="anim-pop fixed z-50 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-soft"
      style={{
        width: LARGURA,
        maxHeight: Math.min(ALTURA_MAXIMA, abaixo ? espacoAbaixo : espacoAcima),
        left: esquerda,
        top: abaixo ? r.bottom + DISTANCIA : undefined,
        bottom: abaixo ? undefined : window.innerHeight - r.top + DISTANCIA,
      }}
    >
      {estado.itens.length === 0 ? (
        <p className="px-3 py-2.5 text-sm text-ink-3">Nenhum bloco com esse nome.</p>
      ) : (
        estado.itens.map((comando, i) => {
          const Icone = comando.icone;
          const ativo = i === indice;
          return (
            <button
              key={comando.id}
              type="button"
              role="option"
              aria-selected={ativo}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => estado.destacar(i)}
              onClick={() => estado.escolher(comando)}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                ativo ? "bg-surface-2" : ""
              }`}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink-2">
                <Icone size={18} strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{comando.rotulo}</span>
                <span className="block truncate text-xs text-ink-3">{comando.descricao}</span>
              </span>
            </button>
          );
        })
      )}
    </div>,
    document.body,
  );
}
