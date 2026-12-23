import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpToLine,
  Minus,
  Plus,
} from "lucide-react";
import { Botao } from "../ui";
import { lugarFinal, semMovimento } from "../home/deslizar";
import { MAX_CS, MAX_RS, MIN_CS, MIN_RS } from "../home/limites";
import { Passo } from "../home/Passo";
import { nomeCurto } from "./acoesItem";
import type { ItemAnotacao } from "../../lib/types";

const FOLGA_TOPO = 190;
const FOLGA_BASE = 110;

export function ArrumarItem({
  item,
  posicao,
  total,
  tamanho: [largura, altura],
  aoMover,
  aoRedimensionar,
  aoFechar,
}: {
  item: ItemAnotacao;
  posicao: number;
  total: number;
  tamanho: [number, number];
  aoMover: (posicao: number) => void;
  aoRedimensionar: (largura: number, altura: number) => void;
  aoFechar: () => void;
}) {
  const barra = useRef<HTMLDivElement>(null);
  const titulo = useId();
  const dica = useId();
  const primeiro = posicao === 0;
  const ultimo = posicao === total - 1;

  useEffect(() => {
    barra.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const cartao = document.querySelector(`[data-moldura="${item.id}"]`);
    if (!cartao) return;
    const r = lugarFinal(cartao);
    const sobra = r.bottom - (window.innerHeight - FOLGA_BASE);
    const falta = r.top - FOLGA_TOPO;
    const andar = falta < 0 ? falta : Math.max(0, Math.min(sobra, falta));
    if (andar !== 0) window.scrollBy({ top: andar, behavior: semMovimento() ? "auto" : "smooth" });
  }, [item.id, posicao, largura, altura]);

  const mover = (para: number) => {
    const destino = Math.min(total - 1, Math.max(0, para));
    if (destino !== posicao) aoMover(destino);
  };

  const redimensionar = (l: number, a: number) => {
    const nova = [Math.min(MAX_CS, Math.max(MIN_CS, l)), Math.min(MAX_RS, Math.max(MIN_RS, a))];
    if (nova[0] !== largura || nova[1] !== altura) aoRedimensionar(nova[0], nova[1]);
  };

  const terminar = () => {
    aoFechar();
    document
      .querySelector<HTMLElement>(`[data-moldura="${item.id}"] [aria-haspopup=menu]`)
      ?.focus({ preventScroll: true });
  };

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const emGrade = window.matchMedia("(min-width: 1024px)").matches;
    const mudar = (l: number, a: number) => emGrade && redimensionar(largura + l, altura + a);
    const acoes: Record<string, () => void> = {
      ArrowLeft: () => (e.shiftKey ? mudar(-1, 0) : mover(posicao - 1)),
      ArrowRight: () => (e.shiftKey ? mudar(1, 0) : mover(posicao + 1)),
      ArrowUp: () => (e.shiftKey ? mudar(0, -1) : mover(posicao - 1)),
      ArrowDown: () => (e.shiftKey ? mudar(0, 1) : mover(posicao + 1)),
      Home: () => mover(0),
      End: () => mover(total - 1),
      Escape: terminar,
    };
    const acao = acoes[e.key];
    if (!acao) return;
    e.preventDefault();
    acao();
  };

  return (
    <div
      ref={barra}
      role="group"
      tabIndex={-1}
      aria-labelledby={titulo}
      aria-describedby={dica}
      onKeyDown={aoTeclar}
      className="anim-pop sticky top-[4.75rem] z-20 rounded-2xl border border-line bg-surface p-2 pl-4 shadow-soft outline-none md:top-[calc(var(--folga-topo,0px)+0.75rem)]"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1 basis-40">
          <p id={titulo} className="truncate text-sm font-semibold text-ink">
            Arrumando "{nomeCurto(item)}"
          </p>
          <p aria-live="polite" className="text-xs text-ink-2">
            Posição {posicao + 1} de {total}
            <span className="max-[1023px]:hidden">
              , largura {largura} e altura {altura}
            </span>
          </p>
        </div>
        <Botao tamanho="sm" onClick={terminar} className="min-[1024px]:order-last">
          Pronto
        </Botao>
        <div className="flex items-center max-[1023px]:-ml-3 max-[1023px]:basis-full">
          <Passo rotulo="Mover para o começo" parado={primeiro} aoClicar={() => mover(0)}>
            <ArrowLeftToLine size={17} className="max-[1023px]:hidden" />
            <ArrowUpToLine size={17} className="min-[1024px]:hidden" />
          </Passo>
          <Passo rotulo="Mover uma posição para trás" parado={primeiro} aoClicar={() => mover(posicao - 1)}>
            <ArrowLeft size={17} className="max-[1023px]:hidden" />
            <ArrowUp size={17} className="min-[1024px]:hidden" />
          </Passo>
          <Passo rotulo="Mover uma posição para a frente" parado={ultimo} aoClicar={() => mover(posicao + 1)}>
            <ArrowRight size={17} className="max-[1023px]:hidden" />
            <ArrowDown size={17} className="min-[1024px]:hidden" />
          </Passo>
          <Passo rotulo="Mover para o fim" parado={ultimo} aoClicar={() => mover(total - 1)}>
            <ArrowRightToLine size={17} className="max-[1023px]:hidden" />
            <ArrowDownToLine size={17} className="min-[1024px]:hidden" />
          </Passo>
        </div>
        <div className="flex items-center gap-4 text-sm text-ink-2 max-[1023px]:hidden">
          <span className="flex items-center">
            Largura
            <Passo
              rotulo="Mais estreito"
              parado={largura <= MIN_CS}
              aoClicar={() => redimensionar(largura - 1, altura)}
            >
              <Minus size={16} />
            </Passo>
            <Passo rotulo="Mais largo" parado={largura >= MAX_CS} aoClicar={() => redimensionar(largura + 1, altura)}>
              <Plus size={16} />
            </Passo>
          </span>
          <span className="flex items-center">
            Altura
            <Passo rotulo="Mais baixo" parado={altura <= MIN_RS} aoClicar={() => redimensionar(largura, altura - 1)}>
              <Minus size={16} />
            </Passo>
            <Passo rotulo="Mais alto" parado={altura >= MAX_RS} aoClicar={() => redimensionar(largura, altura + 1)}>
              <Plus size={16} />
            </Passo>
          </span>
        </div>
      </div>
      <p id={dica} className="mt-1 text-xs text-ink-3 max-[1023px]:sr-only">
        No teclado, as setas movem, Shift com as setas muda o tamanho e Esc termina.
      </p>
    </div>
  );
}
