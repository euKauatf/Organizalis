import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpToLine,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { BotaoIcone } from "../ui";
import { lugarFinal, semMovimento } from "./deslizar";
import { GAP, MAX_CS, MAX_RS, MIN_CS, PASSO_Y } from "./limites";
import { Passo } from "./Passo";

const MARGEM = 12;
const FOLGA_TOPO = 84;
const LARGURAS = [
  { cs: 4, rotulo: "P", nome: "Pequena" },
  { cs: 6, rotulo: "M", nome: "Média" },
  { cs: 8, rotulo: "G", nome: "Grande" },
  { cs: 12, rotulo: "Toda", nome: "Toda a largura" },
];

type Altura = "auto" | "fixa" | "so-fixa" | "nenhuma";

const molduraDe = (id: string) => document.querySelector<HTMLElement>(`[data-moldura="${CSS.escape(id)}"]`);
const linhasDe = (bloco: HTMLElement) => Math.max(1, Math.round((bloco.offsetHeight + GAP) / PASSO_Y));

function areaLivre() {
  const estilo = getComputedStyle(document.documentElement);
  const folga = (nome: string) => (window.innerWidth < 768 ? 0 : parseFloat(estilo.getPropertyValue(nome)) || 0);
  return {
    topo: folga("--folga-topo"),
    base: window.innerHeight - folga("--folga-baixo"),
    direita: window.innerWidth - folga("--folga-direita"),
  };
}

function Escolha({
  ativa,
  rotulo,
  aoClicar,
  children,
}: {
  ativa: boolean;
  rotulo?: string;
  aoClicar: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      aria-label={rotulo}
      title={rotulo}
      onClick={aoClicar}
      className={`min-h-9 flex-1 rounded-lg px-2.5 text-sm font-semibold transition-colors ${
        ativa ? "bg-surface text-ink shadow-soft" : "text-ink-2 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Opcao({ icone, perigo, aoClicar, children }: { icone: ReactNode; perigo?: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-medium transition-colors mouse:min-h-9 ${
        perigo ? "text-bad hover:bg-bad-soft" : "text-ink hover:bg-surface-2"
      }`}
    >
      <span aria-hidden="true" className={perigo ? "" : "text-ink-3"}>
        {icone}
      </span>
      {children}
    </button>
  );
}

export function AjustarBloco({
  id,
  rotulo,
  posicao,
  total,
  cs,
  altura,
  minLinhas,
  emFila,
  editar,
  aoMover,
  aoLargura,
  aoAltura,
  aoAlturaAutomatica,
  aoTrocar,
  aoAdicionar,
  aoRemover,
  aoFechar,
}: {
  id: string;
  rotulo: string;
  posicao: number;
  total: number;
  cs: number;
  altura: Altura;
  minLinhas: number;
  emFila: boolean;
  editar?: { rotulo: string; aoClicar: () => void };
  aoMover: (posicao: number) => void;
  aoLargura: (cs: number) => void;
  aoAltura: (rs: number) => void;
  aoAlturaAutomatica: () => void;
  aoTrocar: () => void;
  aoAdicionar: () => void;
  aoRemover: () => void;
  aoFechar: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [linhas, setLinhas] = useState<number | null>(null);
  const fechar = useRef(aoFechar);
  const titulo = useId();
  const dica = useId();
  const primeiro = posicao === 0;
  const ultimo = posicao === total - 1;

  useEffect(() => {
    fechar.current = aoFechar;
  });

  useEffect(() => {
    caixa.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const el = caixa.current;
    const bloco = molduraDe(id);
    if (!el || !bloco) return;
    const raiz = document.documentElement.style;
    const colocar = () => {
      if (window.innerWidth < 768) {
        el.style.left = "";
        el.style.top = "";
        raiz.setProperty("--folga-painel", `${el.offsetHeight + MARGEM}px`);
        return;
      }
      raiz.removeProperty("--folga-painel");
      const area = areaLivre();
      const r = lugarFinal(bloco);
      const { offsetWidth: largura, offsetHeight: alto } = el;
      const inicio = bloco.parentElement?.getBoundingClientRect().left ?? 0;
      const cabeDepois = r.right + MARGEM + largura <= area.direita - MARGEM;
      const cabeAntes = r.left - MARGEM - largura >= inicio;
      const esquerda = cabeDepois ? r.right + MARGEM : cabeAntes ? r.left - MARGEM - largura : r.right - largura - MARGEM;
      const topo = cabeDepois || cabeAntes ? r.top : r.top + 40;
      el.style.left = `${Math.max(MARGEM, esquerda)}px`;
      el.style.top = `${Math.max(area.topo + MARGEM, Math.min(topo, area.base - alto - MARGEM))}px`;
    };
    colocar();
    const observador = new ResizeObserver(() => {
      colocar();
      setLinhas(linhasDe(bloco));
    });
    observador.observe(bloco);
    observador.observe(el);
    window.addEventListener("scroll", colocar, true);
    window.addEventListener("resize", colocar);
    return () => {
      observador.disconnect();
      window.removeEventListener("scroll", colocar, true);
      window.removeEventListener("resize", colocar);
      raiz.removeProperty("--folga-painel");
    };
  }, [id, posicao, cs, altura]);

  useEffect(() => {
    const el = caixa.current;
    const bloco = molduraDe(id);
    if (!el || !bloco) return;
    const r = lugarFinal(bloco);
    const area = areaLivre();
    const base = window.innerWidth < 768 ? el.getBoundingClientRect().top - MARGEM : area.base - MARGEM;
    const falta = r.top - Math.max(FOLGA_TOPO, area.topo + MARGEM);
    const andar = falta < 0 ? falta : Math.max(0, Math.min(r.bottom - base, falta));
    if (andar !== 0) window.scrollBy({ top: andar, behavior: semMovimento() ? "auto" : "smooth" });
  }, [id, posicao, cs]);

  useEffect(() => {
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      const pega = molduraDe(id)?.querySelector("[data-pega]");
      if (!caixa.current?.contains(alvo) && !pega?.contains(alvo)) fechar.current();
    };
    document.addEventListener("pointerdown", fora, true);
    return () => document.removeEventListener("pointerdown", fora, true);
  }, [id]);

  const terminar = () => {
    molduraDe(id)?.querySelector<HTMLElement>("[data-pega]")?.focus({ preventScroll: true });
    aoFechar();
  };

  const mover = (para: number) => {
    const destino = Math.min(total - 1, Math.max(0, para));
    if (destino !== posicao) aoMover(destino);
  };

  const alargar = (d: number) => {
    const novo = Math.min(MAX_CS, Math.max(MIN_CS, cs + d));
    if (novo !== cs) aoLargura(novo);
  };

  const esticar = (d: number) => {
    const bloco = molduraDe(id);
    if (!bloco || altura === "nenhuma") return;
    const atual = linhasDe(bloco);
    const novo = Math.min(MAX_RS, Math.max(minLinhas, atual + d));
    if (Math.sign(novo - atual) === Math.sign(d)) aoAltura(novo);
  };

  const aoSair = (e: FocusEvent) => {
    const para = e.relatedTarget;
    if (!para || caixa.current?.contains(para) || molduraDe(id)?.querySelector("[data-pega]")?.contains(para)) return;
    aoFechar();
  };

  const aoTeclar = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const emGrade = window.matchMedia("(min-width: 1024px)").matches;
    const acoes: Record<string, () => void> = {
      ArrowLeft: () => (e.shiftKey ? emGrade && alargar(-1) : mover(posicao - 1)),
      ArrowRight: () => (e.shiftKey ? emGrade && alargar(1) : mover(posicao + 1)),
      ArrowUp: () => (e.shiftKey ? emGrade && esticar(-1) : mover(posicao - 1)),
      ArrowDown: () => (e.shiftKey ? emGrade && esticar(1) : mover(posicao + 1)),
      Home: () => mover(0),
      End: () => mover(total - 1),
      Escape: terminar,
    };
    const acao = acoes[e.key];
    if (!acao) return;
    e.preventDefault();
    e.stopPropagation();
    acao();
  };

  return createPortal(
    <div
      ref={caixa}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={titulo}
      aria-describedby={dica}
      onKeyDown={aoTeclar}
      onBlur={aoSair}
      className="anim-pop fixed z-40 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-3 shadow-soft outline-none! max-md:inset-x-3 max-md:bottom-[calc(5rem+env(safe-area-inset-bottom))] max-md:max-h-[calc(100dvh-10rem-env(safe-area-inset-bottom))] md:max-h-[calc(100dvh-var(--folga-topo,0px)-var(--folga-baixo,0px)-1.5rem)] md:w-72"
    >
      <div className="flex items-start justify-between gap-2 pl-2.5">
        <div className="min-w-0">
          <p id={titulo} className="truncate font-semibold text-ink">
            {rotulo}
          </p>
          <p aria-live="polite" className="text-xs text-ink-2">
            Posição {posicao + 1} de {total}
            <span className="max-lg:hidden">
              , largura {cs} de {MAX_CS}
              {altura === "auto" ? (
                <span className="sr-only">, altura automática</span>
              ) : (
                altura !== "nenhuma" && linhas !== null && `, altura ${linhas}`
              )}
            </span>
          </p>
        </div>
        <BotaoIcone rotulo="Fechar ajustes" onClick={terminar} className="-mr-1 -mt-1 shrink-0">
          <X size={16} />
        </BotaoIcone>
      </div>

      <div className="mt-2 space-y-2 pl-2.5 max-lg:hidden">
        <div role="group" aria-label="Largura">
          <p className="mb-1 text-xs font-semibold text-ink-2">Largura</p>
          <div className="flex rounded-xl bg-surface-2 p-1">
            {LARGURAS.map((l) => (
              <Escolha key={l.cs} ativa={cs === l.cs} rotulo={l.nome} aoClicar={() => aoLargura(l.cs)}>
                {l.rotulo}
              </Escolha>
            ))}
          </div>
          {emFila && <p className="mt-1 text-xs text-ink-3">Numa linha só de botões, eles dividem o espaço por igual.</p>}
        </div>
        {altura !== "nenhuma" && (
          <div role="group" aria-label="Altura" className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink-2">Altura</p>
            <div className="flex items-center">
              {altura !== "so-fixa" && (
                <button
                  type="button"
                  aria-pressed={altura === "auto"}
                  onClick={aoAlturaAutomatica}
                  className={`min-h-9 rounded-lg px-2.5 text-sm font-semibold transition-colors ${
                    altura === "auto" ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  Automática
                </button>
              )}
              <Passo rotulo="Mais baixo" parado={linhas !== null && linhas <= minLinhas} aoClicar={() => esticar(-1)}>
                <Minus size={16} />
              </Passo>
              <Passo rotulo="Mais alto" parado={linhas !== null && linhas >= MAX_RS} aoClicar={() => esticar(1)}>
                <Plus size={16} />
              </Passo>
            </div>
          </div>
        )}
      </div>

      <div role="group" aria-label="Mover" className="mt-1 flex items-center justify-between pl-2.5">
        <p className="text-xs font-semibold text-ink-2">Mover</p>
        <div className="flex">
          <Passo rotulo="Mover para o começo" parado={primeiro} aoClicar={() => mover(0)}>
            <ArrowLeftToLine size={17} className="max-lg:hidden" />
            <ArrowUpToLine size={17} className="lg:hidden" />
          </Passo>
          <Passo rotulo="Mover uma posição para trás" parado={primeiro} aoClicar={() => mover(posicao - 1)}>
            <ArrowLeft size={17} className="max-lg:hidden" />
            <ArrowUp size={17} className="lg:hidden" />
          </Passo>
          <Passo rotulo="Mover uma posição para a frente" parado={ultimo} aoClicar={() => mover(posicao + 1)}>
            <ArrowRight size={17} className="max-lg:hidden" />
            <ArrowDown size={17} className="lg:hidden" />
          </Passo>
          <Passo rotulo="Mover para o fim" parado={ultimo} aoClicar={() => mover(total - 1)}>
            <ArrowRightToLine size={17} className="max-lg:hidden" />
            <ArrowDownToLine size={17} className="lg:hidden" />
          </Passo>
        </div>
      </div>

      <div className="mt-1 border-t border-line pt-1">
        {editar && (
          <Opcao icone={<Pencil size={16} />} aoClicar={() => { terminar(); editar.aoClicar(); }}>
            {editar.rotulo}
          </Opcao>
        )}
        <Opcao icone={<ArrowLeftRight size={16} />} aoClicar={() => { terminar(); aoTrocar(); }}>
          Trocar conteúdo
        </Opcao>
        <Opcao icone={<Plus size={16} />} aoClicar={() => { terminar(); aoAdicionar(); }}>
          Adicionar bloco depois deste
        </Opcao>
        <Opcao icone={<Trash2 size={16} />} perigo aoClicar={() => { terminar(); aoRemover(); }}>
          Remover
        </Opcao>
      </div>
      <p id={dica} className="mt-1 px-2.5 text-xs text-ink-3 max-lg:sr-only">
        Teclado: setas movem, Shift com setas muda o tamanho.
      </p>
    </div>,
    document.body,
  );
}
