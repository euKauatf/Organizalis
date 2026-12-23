import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

interface Ponto {
  x: number;
  y: number;
}

export const CURVA = "cubic-bezier(0.2, 0.7, 0.2, 1)";

export function semMovimento(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function deslocamento(el: Element): Ponto {
  const [x = 0, y = 0] = getComputedStyle(el).translate.split(" ").map((v) => parseFloat(v) || 0);
  return { x, y };
}

export function lugarFinal(el: Element): DOMRect {
  const r = el.getBoundingClientRect();
  const d = deslocamento(el);
  const escala = parseFloat(getComputedStyle(el).scale) || 1;
  const largura = r.width / escala;
  const altura = r.height / escala;
  return new DOMRect(
    r.x - d.x - (largura - r.width) / 2,
    r.y - d.y - (altura - r.height) / 2,
    largura,
    altura,
  );
}

function lerLugares(grade: HTMLElement): Map<string, Ponto> {
  const origem = grade.getBoundingClientRect();
  const lugares = new Map<string, Ponto>();
  for (const el of grade.querySelectorAll<HTMLElement>(":scope > [data-moldura]")) {
    const r = lugarFinal(el);
    lugares.set(el.dataset.moldura ?? "", { x: r.x - origem.x, y: r.y - origem.y });
  }
  return lugares;
}

export function useDeslizar(gradeRef: RefObject<HTMLElement | null>, chave: string, posicoes: string, ativo: boolean) {
  const lugares = useRef<Map<string, Ponto> | null>(null);

  useLayoutEffect(() => {
    const grade = gradeRef.current;
    if (!grade || !ativo) return;
    const antes = lugares.current;
    const agora = lerLugares(grade);
    lugares.current = agora;
    if (!antes || semMovimento()) return;
    for (const el of grade.querySelectorAll<HTMLElement>(":scope > [data-moldura]")) {
      const id = el.dataset.moldura ?? "";
      const de = antes.get(id);
      const para = agora.get(id);
      if (!para) continue;
      if (!de) {
        el.animate({ opacity: [0, 1], scale: ["0.96", "1"] }, { duration: 200, easing: CURVA });
        continue;
      }
      const d = deslocamento(el);
      const x = de.x + d.x - para.x;
      const y = de.y + d.y - para.y;
      for (const a of el.getAnimations()) if (a.id === "deslizar") a.cancel();
      if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
      el.animate({ translate: [`${x}px ${y}px`, "0px 0px"] }, { id: "deslizar", duration: 220, easing: CURVA });
    }
  }, [gradeRef, chave, ativo]);

  useLayoutEffect(() => {
    if (gradeRef.current && ativo) lugares.current = lerLugares(gradeRef.current);
  }, [gradeRef, posicoes, ativo]);

  useEffect(() => {
    const grade = gradeRef.current;
    if (!grade || !ativo) return;
    const observador = new ResizeObserver(() => {
      lugares.current = lerLugares(grade);
    });
    observador.observe(grade);
    return () => observador.disconnect();
  }, [gradeRef, ativo]);
}
