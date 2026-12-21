import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Caixa } from "./Caixa";

export const GAP = 12;
export const LINHA = 56;

const COLUNAS = 12;
const MIN_CS = 3;
const MAX_CS = 12;
const MAX_RS = 18;
const LIMIAR = 5;
const ESPERA_SEGURAR = 150;
const FORA_DO_ARRASTE = ".ProseMirror, button, input, textarea, select, [data-sem-arrastar]";

type Evento = ReactPointerEvent<HTMLElement>;

interface Medida {
  id: string;
  cs: number;
  rs: number;
  fixa: boolean;
}

export interface Posicao {
  cx: number;
  ry: number;
  cs: number;
  rs: number;
}

export interface ItemGrade {
  id: string;
  cs: number;
  rs: number;
}

interface Props<T extends ItemGrade> {
  itens: T[];
  editando: boolean;
  rotulo: (item: T) => string;
  semMoldura: (item: T) => boolean;
  conteudo: (item: T) => ReactNode;
  fixa?: (item: T) => boolean;
  minLinhas?: (item: T) => number;
  rotuloRemover?: string;
  segurarParaArrastar?: boolean;
  onReordenar: (ids: string[]) => void;
  onTamanho: (id: string, cs: number, rs: number) => void;
  onTrocar?: (id: string) => void;
  onRemover: (id: string) => void;
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function dividir(n: number, total: number): number[] {
  const base = Math.floor(total / n);
  const sobra = total - base * n;
  return Array.from({ length: n }, (_, k) => base + (k < sobra ? 1 : 0));
}

export function posicionar(medidas: Medida[]): Map<string, Posicao> {
  const topo: number[] = Array.from({ length: COLUNAS }, () => 0);
  const pos = new Map<string, Posicao>();

  for (const m of medidas) {
    const cs = Math.min(m.cs, COLUNAS);
    let melhorX = 0;
    let melhorY = Infinity;
    for (let x = 0; x + cs <= COLUNAS; x++) {
      const y = Math.max(...topo.slice(x, x + cs));
      if (y < melhorY) {
        melhorX = x;
        melhorY = y;
      }
    }
    pos.set(m.id, { cx: melhorX + 1, ry: melhorY + 1, cs, rs: m.rs });
    topo.fill(melhorY + m.rs, melhorX, melhorX + cs);
  }

  const porId = new Map(medidas.map((m) => [m.id, m]));
  const botoes = [...pos.entries()].filter(([id]) => porId.get(id)?.fixa);
  const faixas = new Set(botoes.map(([, p]) => p.ry));
  for (const ry of faixas) {
    const linha = botoes.filter(([, p]) => p.ry === ry).sort(([, a], [, b]) => a.cx - b.cx);
    const soma = linha.reduce((s, [, p]) => s + p.cs, 0);
    const ocupada = [...pos.entries()].some(([id, p]) => !porId.get(id)?.fixa && p.ry <= ry && ry < p.ry + p.rs);
    if (linha.length < 2 || ocupada || soma >= COLUNAS) continue;
    const larguras = dividir(linha.length, COLUNAS);
    let cx = 1;
    linha.forEach(([id, p], k) => {
      pos.set(id, { ...p, cx, cs: larguras[k] });
      cx += larguras[k];
    });
  }
  return pos;
}

function trocarPosicao(ids: string[], id: string, destino: string): string[] {
  const de = ids.indexOf(id);
  const para = ids.indexOf(destino);
  if (de < 0 || para < 0 || de === para) return ids;
  const copia = [...ids];
  copia.splice(de, 1);
  copia.splice(para, 0, id);
  return copia;
}

export function Grade<T extends ItemGrade>({
  itens,
  editando,
  rotulo,
  semMoldura,
  conteudo,
  fixa: ehFixa = () => false,
  minLinhas = () => 2,
  rotuloRemover,
  segurarParaArrastar = false,
  onReordenar,
  onTamanho,
  onTrocar,
  onRemover,
}: Props<T>) {
  const gradeRef = useRef<HTMLDivElement>(null);
  const [ordem, setOrdemState] = useState<string[] | null>(null);
  const ordemRef = useRef<string[] | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [tamanho, setTamanho] = useState<Medida | null>(null);
  const gestoAtivo = useRef<(() => void) | null>(null);

  useEffect(() => () => gestoAtivo.current?.(), []);

  const setOrdem = (nova: string[] | null) => {
    ordemRef.current = nova;
    setOrdemState(nova);
  };

  const iniciarOrdem = (id: string, e: Evento, segurando = false) => {
    const quadro = e.currentTarget.closest<HTMLElement>("[data-moldura]");
    if (!quadro || gestoAtivo.current || e.button !== 0) return;
    if (segurando && (e.pointerType !== "mouse" || (e.target as HTMLElement).closest(FORA_DO_ARRASTE))) return;
    let pronto = !segurando;
    const espera = segurando
      ? setTimeout(() => {
          pronto = true;
          window.getSelection()?.removeAllRanges();
          comecar();
        }, ESPERA_SEGURAR)
      : undefined;
    const semArrasteNativo = (ev: DragEvent) => ev.preventDefault();

    const inicio = { x: e.clientX, y: e.clientY };
    const base = itens.map((i) => i.id);
    let fantasma: HTMLElement | null = null;
    let ultimo: string | null = null;

    const comecar = () => {
      const r = quadro.getBoundingClientRect();
      const copia = quadro.cloneNode(true) as HTMLElement;
      copia.removeAttribute("data-moldura");
      copia.classList.remove("opacity-40");
      Object.assign(copia.style, {
        position: "fixed",
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        margin: "0",
        zIndex: "60",
        pointerEvents: "none",
        opacity: "0.82",
        transition: "none",
        boxShadow: "0 18px 40px -12px rgb(0 0 0 / 0.45)",
      });
      document.body.appendChild(copia);
      document.body.style.userSelect = "none";
      fantasma = copia;
      setArrastando(id);
    };

    const mover = (ev: PointerEvent) => {
      const distancia = Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y);
      if (!pronto) {
        if (distancia >= LIMIAR) fim(false);
        return;
      }
      if (!fantasma) {
        if (distancia < LIMIAR) return;
        comecar();
      }
      const f = fantasma;
      if (f) f.style.transform = `translate(${ev.clientX - inicio.x}px, ${ev.clientY - inicio.y}px)`;

      const destino =
        document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .map((el) => el.closest<HTMLElement>("[data-moldura]"))
          .find((el) => el && el.dataset.moldura !== id)?.dataset.moldura ?? null;
      if (destino && destino !== ultimo) setOrdem(trocarPosicao(ordemRef.current ?? base, id, destino));
      ultimo = destino;
    };

    const fim = (aplicar: boolean) => {
      clearTimeout(espera);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("dragstart", semArrasteNativo);
      gestoAtivo.current = null;
      if (!fantasma) return;
      if (segurando) {
        const engolirClique = (ev: MouseEvent) => {
          ev.preventDefault();
          ev.stopPropagation();
        };
        window.addEventListener("click", engolirClique, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", engolirClique, { capture: true }), 0);
      }
      fantasma.remove();
      document.body.style.userSelect = "";
      setArrastando(null);
      const final = ordemRef.current;
      setOrdem(null);
      if (aplicar && final) onReordenar(final);
    };
    const soltar = () => fim(true);
    const cancelar = () => fim(false);

    gestoAtivo.current = () => fim(false);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("dragstart", semArrasteNativo);
  };

  const iniciarTamanho = (item: T, csAtual: number, rsAtual: number, e: Evento) => {
    const grade = gradeRef.current;
    if (!grade || grade.clientWidth === 0 || gestoAtivo.current) return;
    e.preventDefault();
    e.stopPropagation();
    const passoX = (grade.clientWidth - GAP * (COLUNAS - 1)) / COLUNAS + GAP;
    const passoY = LINHA + GAP;
    const fixa = ehFixa(item);
    const minRs = minLinhas(item);
    const x0 = e.clientX;
    const y0 = e.clientY;
    let medida: Medida = { id: item.id, cs: csAtual, rs: rsAtual, fixa };
    setTamanho(medida);

    const mover = (ev: PointerEvent) => {
      const cs = limitar(csAtual + Math.round((ev.clientX - x0) / passoX), MIN_CS, MAX_CS);
      const rs = fixa ? rsAtual : limitar(rsAtual + Math.round((ev.clientY - y0) / passoY), minRs, MAX_RS);
      if (cs !== medida.cs || rs !== medida.rs) {
        medida = { id: item.id, cs, rs, fixa };
        setTamanho(medida);
      }
    };

    const fim = (aplicar: boolean) => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      gestoAtivo.current = null;
      setTamanho(null);
      if (aplicar && (medida.cs !== csAtual || medida.rs !== rsAtual)) {
        onTamanho(item.id, medida.cs, medida.rs);
      }
    };
    const soltar = () => fim(true);
    const cancelar = () => fim(false);

    gestoAtivo.current = () => fim(false);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
  };

  const porId = new Map(itens.map((i) => [i.id, i]));
  const visiveis = (ordem ?? itens.map((i) => i.id)).map((id) => porId.get(id)).filter((i): i is T => i !== undefined);
  const medidas: Medida[] = visiveis.map((i) => {
    const ativo = tamanho?.id === i.id ? tamanho : null;
    const fixa = ehFixa(i);
    return {
      id: i.id,
      cs: ativo?.cs ?? i.cs,
      rs: fixa ? 1 : (ativo?.rs ?? i.rs),
      fixa,
    };
  });
  const pos = posicionar(medidas);

  return (
    <div ref={gradeRef} className="grade">
      {visiveis.map((item) => {
        const p = pos.get(item.id) ?? { cx: 1, ry: 1, cs: 12, rs: 2 };
        return (
          <Caixa
            key={item.id}
            id={item.id}
            rotulo={rotulo(item)}
            cs={p.cs}
            rs={p.rs}
            cx={p.cx}
            ry={p.ry}
            semMoldura={semMoldura(item)}
            editando={editando}
            arrastando={arrastando === item.id}
            redimensionando={tamanho?.id === item.id}
            segurar={segurarParaArrastar}
            onArrastarDown={(e) => iniciarOrdem(item.id, e, !editando)}
            onAlcaDown={(e) => iniciarTamanho(item, p.cs, p.rs, e)}
            rotuloRemover={rotuloRemover}
            onTrocar={onTrocar ? () => onTrocar(item.id) : undefined}
            onRemover={() => onRemover(item.id)}
          >
            {conteudo(item)}
          </Caixa>
        );
      })}
    </div>
  );
}
