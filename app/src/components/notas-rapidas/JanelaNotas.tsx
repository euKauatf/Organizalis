import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as EventoPonteiro } from "react";
import { GripHorizontal, X } from "lucide-react";
import { BotaoCabecalho, PainelNotas } from "./PainelNotas";
import type { EstadoNotas } from "./notas";
import { useAtalhoNotas } from "../../lib/hooks";

const MARGEM = 8;
const consulta = "(min-width: 768px)";

function assinarTela(ouvir: () => void) {
  const mq = window.matchMedia(consulta);
  mq.addEventListener("change", ouvir);
  return () => mq.removeEventListener("change", ouvir);
}

function folga(variavel: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(variavel)) || 0;
}

function limitar(valor: number, minimo: number, maximo: number) {
  return Math.max(minimo, Math.min(valor, Math.max(minimo, maximo)));
}

export function JanelaNotas({
  estado,
  setEstado,
  aoFechar,
}: {
  estado: EstadoNotas;
  setEstado: (novo: EstadoNotas | ((atual: EstadoNotas) => EstadoNotas)) => void;
  aoFechar: () => void;
}) {
  const { texto: textoDoAtalho } = useAtalhoNotas();
  const telaGrande = useSyncExternalStore(assinarTela, () => window.matchMedia(consulta).matches);
  const [arrasto, setArrasto] = useState<{ x: number; y: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const inicio = useRef({ px: 0, py: 0, x: 0, y: 0 });

  const largura = Math.min(estado.largura, window.innerWidth - MARGEM * 2);
  const altura = Math.min(estado.altura, window.innerHeight - MARGEM * 2);
  const posX = arrasto?.x ?? (estado.x < 0 ? window.innerWidth - largura - 24 - folga("--folga-direita") : estado.x);
  const posY = arrasto?.y ?? (estado.y < 0 ? window.innerHeight - altura - 24 - folga("--folga-baixo") : estado.y);
  const x = limitar(posX, MARGEM, window.innerWidth - largura - MARGEM);
  const y = limitar(posY, MARGEM, window.innerHeight - altura - MARGEM);

  useEffect(() => {
    const el = caixa.current;
    if (!el || !telaGrande) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const observador = new ResizeObserver(([entrada]) => {
      const caixaBorda = entrada.borderBoxSize[0];
      const width = caixaBorda ? caixaBorda.inlineSize : entrada.contentRect.width;
      const height = caixaBorda ? caixaBorda.blockSize : entrada.contentRect.height;
      clearTimeout(espera);
      espera = setTimeout(() => {
        setEstado((atual) =>
          Math.abs(atual.largura - width) < 2 && Math.abs(atual.altura - height) < 2
            ? atual
            : { ...atual, largura: Math.round(width), altura: Math.round(height) },
        );
      }, 250);
    });
    observador.observe(el);
    return () => {
      clearTimeout(espera);
      observador.disconnect();
    };
  }, [telaGrande, setEstado]);

  const comecarArrasto = (e: EventoPonteiro<HTMLDivElement>) => {
    if (!telaGrande || e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    inicio.current = { px: e.clientX, py: e.clientY, x, y };
    setArrasto({ x, y });
  };

  const moverArrasto = (e: EventoPonteiro<HTMLDivElement>) => {
    if (!arrasto) return;
    setArrasto({
      x: inicio.current.x + e.clientX - inicio.current.px,
      y: inicio.current.y + e.clientY - inicio.current.py,
    });
  };

  const soltarArrasto = () => {
    if (!arrasto) return;
    setEstado((atual) => ({ ...atual, x: Math.round(x), y: Math.round(y) }));
    setArrasto(null);
  };

  return (
    <section
      ref={caixa}
      aria-label="Notas rápidas"
      className={`vidro-nota anim-pop fixed z-40 flex flex-col overflow-hidden rounded-2xl ${
        telaGrande ? "resize" : "inset-x-2 bottom-[76px] h-[65vh]"
      }`}
      style={
        telaGrande ? { left: x, top: y, width: largura, height: altura, minWidth: 300, minHeight: 240 } : undefined
      }
    >
      <PainelNotas
        estado={estado}
        setEstado={setEstado}
        cabecalho={{
          onPointerDown: comecarArrasto,
          onPointerMove: moverArrasto,
          onPointerUp: soltarArrasto,
          onPointerCancel: soltarArrasto,
          className: telaGrande ? (arrasto ? "cursor-grabbing" : "cursor-grab") : "",
        }}
        inicioCabecalho={telaGrande && <GripHorizontal size={16} aria-hidden="true" className="shrink-0 text-ink-3" />}
        acoes={
          <>
            <BotaoCabecalho rotulo={`Esconder (${textoDoAtalho})`} onClick={aoFechar}>
              <X size={17} />
            </BotaoCabecalho>
          </>
        }
      />
    </section>
  );
}
