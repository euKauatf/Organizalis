import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Caixa } from "./Caixa";
import { CURVA, lugarFinal, semMovimento, useDeslizar } from "./deslizar";
import { GAP, MAX_CS, MAX_RS, MIN_CS, MIN_RS, PASSO_Y } from "./limites";

const UNIDADE = 4;

const COLUNAS = 12;
const LIMIAR = 5;
const ESPERA_SEGURAR = 150;
const ESPERA_NA_BORDA = 220;
const FOLGA_DA_TROCA = 8;
const FORA_DO_ARRASTE = ".ProseMirror, button:not([data-arrastavel]), input, textarea, select, [data-sem-arrastar]";

type Evento = ReactPointerEvent<HTMLElement>;

interface Medida {
  id: string;
  cs: number;
  rs: number;
  fixa: boolean;
  mudouAltura?: boolean;
}

interface Posicao {
  cx: number;
  ry: number;
  cs: number;
  rs: number;
  faixa?: number;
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
  meia?: (item: T) => boolean;
  alturaAuto?: (item: T) => boolean;
  ajustando?: string;
  onAjustar?: (id: string | null) => void;
  segurarParaArrastar?: boolean;
  animar?: boolean;
  destaque?: string;
  saindo?: string[];
  recebe?: (alvo: T, item: T) => boolean;
  onGuardar?: (id: string, alvo: string) => void;
  onReordenar: (ids: string[]) => void;
  onTamanho: (id: string, cs: number, rs: number, mudouAltura: boolean) => void;
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function dividir(n: number, total: number): number[] {
  const base = Math.floor(total / n);
  const sobra = total - base * n;
  return Array.from({ length: n }, (_, k) => base + (k < sobra ? 1 : 0));
}

function posicionar(medidas: Medida[]): Map<string, Posicao> {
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
    if (linha.length < 2 || ocupada) continue;
    linha.forEach(([id, p]) => pos.set(id, { ...p, faixa: ry }));
    if (soma >= COLUNAS) continue;
    const larguras = dividir(linha.length, COLUNAS);
    let cx = 1;
    linha.forEach(([id, p], k) => {
      pos.set(id, { ...p, faixa: ry, cx, cs: larguras[k] });
      cx += larguras[k];
    });
  }
  return pos;
}

function assentar(pos: Map<string, Posicao>, alturas: Map<string, number>): Map<string, Posicao> {
  const topo: number[] = Array.from({ length: COLUNAS }, () => 0);
  const nova = new Map<string, Posicao>();
  const topoDaFaixa = new Map<number, number>();
  const emOrdem = [...pos.entries()].sort(([, a], [, b]) => a.ry - b.ry || a.cx - b.cx);
  for (const [id, p] of emOrdem) {
    const de = p.cx - 1;
    const grupo = p.faixa ? emOrdem.filter(([, o]) => o.faixa === p.faixa).map(([, o]) => o) : [p];
    const y =
      (p.faixa && topoDaFaixa.get(p.faixa)) ??
      Math.max(...grupo.flatMap((o) => topo.slice(o.cx - 1, o.cx - 1 + o.cs)));
    if (p.faixa) topoDaFaixa.set(p.faixa, y);
    const rs = alturas.get(id) ?? p.rs;
    nova.set(id, { ...p, ry: y + 1, rs });
    topo.fill(y + rs, de, de + p.cs);
  }
  return nova;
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

function completar(ids: string[], itens: ItemGrade[]): string[] {
  const existentes = new Set(itens.map((i) => i.id));
  const completa = ids.filter((id) => existentes.has(id));
  const presentes = new Set(completa);
  itens.forEach(({ id }, lugar) => {
    if (!presentes.has(id)) completa.splice(lugar, 0, id);
  });
  return completa;
}

function noMeio(r: DOMRect, x: number, y: number): boolean {
  const bordaX = Math.min(56, r.width * 0.22);
  const bordaY = Math.min(40, r.height * 0.2);
  return x > r.left + bordaX && x < r.right - bordaX && y > r.top + bordaY && y < r.bottom - bordaY;
}

function aosPares<T extends ItemGrade>(itens: T[], meia?: (item: T) => boolean): Set<string> {
  const pares = new Set<string>();
  let espera: string | null = null;
  for (const item of itens) {
    if (!meia?.(item)) espera = null;
    else if (espera === null) espera = item.id;
    else {
      pares.add(espera).add(item.id);
      espera = null;
    }
  }
  return pares;
}

export function Grade<T extends ItemGrade>({
  itens,
  editando,
  rotulo,
  semMoldura,
  conteudo,
  fixa: ehFixa = () => false,
  minLinhas = () => MIN_RS,
  meia,
  alturaAuto,
  ajustando,
  onAjustar,
  segurarParaArrastar = false,
  animar = false,
  destaque,
  saindo,
  recebe,
  onGuardar,
  onReordenar,
  onTamanho,
}: Props<T>) {
  const gradeRef = useRef<HTMLDivElement>(null);
  const [ordem, setOrdemState] = useState<string[] | null>(null);
  const ordemRef = useRef<string[] | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [recebendo, setRecebendo] = useState<string | null>(null);
  const [tamanho, setTamanho] = useState<Medida | null>(null);
  const [alturas, setAlturas] = useState<Record<string, number>>({});
  const gestoAtivo = useRef<(() => void) | null>(null);

  const recente = useRef({ itens, recebe, onGuardar, onReordenar, onTamanho, onAjustar });
  useLayoutEffect(() => {
    recente.current = { itens, recebe, onGuardar, onReordenar, onTamanho, onAjustar };
  });

  useEffect(() => () => gestoAtivo.current?.(), []);

  const medir = (id: string, altura: number) =>
    setAlturas((atual) => (atual[id] === altura ? atual : { ...atual, [id]: altura }));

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
    let ponto = inicio;
    let origem = new DOMRect();
    let fantasma: HTMLElement | null = null;
    let moveu = false;
    let ultimo: string | null = null;
    let trocaEm: { x: number; y: number } | null = null;
    let alvo: string | null = null;
    let naBorda: string | null = null;
    let esperaBorda: ReturnType<typeof setTimeout> | undefined;

    const comecar = () => {
      origem = quadro.getBoundingClientRect();
      const copia = quadro.cloneNode(true) as HTMLElement;
      copia.removeAttribute("data-moldura");
      copia.classList.remove("opacity-40");
      Object.assign(copia.style, {
        position: "fixed",
        left: `${origem.left}px`,
        top: `${origem.top}px`,
        width: `${origem.width}px`,
        height: `${origem.height}px`,
        margin: "0",
        zIndex: "60",
        pointerEvents: "none",
        opacity: "0.82",
        transformOrigin: `${inicio.x - origem.left}px ${inicio.y - origem.top}px`,
        transition: animar ? `scale 160ms ${CURVA}, opacity 160ms ease` : "none",
        boxShadow: "0 18px 40px -12px rgb(0 0 0 / 0.45)",
      });
      document.body.appendChild(copia);
      document.body.style.userSelect = "none";
      fantasma = copia;
      setArrastando(id);
      recente.current.onAjustar?.(null);
    };

    const quadros = () =>
      Array.from(gradeRef.current?.querySelectorAll<HTMLElement>(":scope > [data-moldura]") ?? []).filter(
        (el) => el.dataset.moldura !== id,
      );

    const apontar = (novo: string | null) => {
      if (novo === alvo) return;
      alvo = novo;
      setRecebendo(novo);
      if (fantasma) {
        fantasma.style.scale = novo ? "0.45" : "1";
        fantasma.style.opacity = novo ? "0.95" : "0.82";
      }
    };

    const sairDaBorda = () => {
      clearTimeout(esperaBorda);
      naBorda = null;
    };

    const naGrade = () => {
      const r = gradeRef.current?.getBoundingClientRect();
      return { x: ponto.x - (r?.left ?? 0), y: ponto.y - (r?.top ?? 0) };
    };

    const trocarCom = (destino: string) => {
      trocaEm = naGrade();
      ultimo = destino;
      setOrdem(trocarPosicao(completar(ordemRef.current ?? base, recente.current.itens), id, destino));
    };

    const avaliar = () => {
      const { x, y } = ponto;
      const achado = quadros()
        .map((el) => ({ id: el.dataset.moldura ?? "", r: lugarFinal(el) }))
        .find(({ r }) => x >= r.left && x < r.right && y >= r.top && y < r.bottom);
      const { itens: atuais, recebe: aceita } = recente.current;
      const item = atuais.find((i) => i.id === id);
      const outro = atuais.find((i) => i.id === achado?.id);
      if (achado && outro && item && aceita?.(outro, item)) {
        if (noMeio(achado.r, x, y)) {
          sairDaBorda();
          apontar(achado.id);
          return;
        }
        apontar(null);
        if (naBorda === achado.id || ultimo === achado.id) return;
        sairDaBorda();
        naBorda = achado.id;
        esperaBorda = setTimeout(() => {
          naBorda = null;
          trocarCom(achado.id);
        }, ESPERA_NA_BORDA);
        return;
      }
      sairDaBorda();
      apontar(null);
      if (!achado) {
        ultimo = null;
        return;
      }
      const aqui = naGrade();
      const perto = trocaEm && Math.hypot(aqui.x - trocaEm.x, aqui.y - trocaEm.y) < FOLGA_DA_TROCA;
      if (achado.id !== ultimo && !perto) trocarCom(achado.id);
    };

    const mover = (ev: PointerEvent) => {
      const distancia = Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y);
      if (!pronto) {
        if (distancia >= LIMIAR) fim(false);
        return;
      }
      if (!moveu && distancia < LIMIAR) return;
      moveu = true;
      if (!fantasma) comecar();
      ponto = { x: ev.clientX, y: ev.clientY };
      if (fantasma) fantasma.style.translate = `${ponto.x - inicio.x}px ${ponto.y - inicio.y}px`;
      avaliar();
    };

    const pousar = (f: HTMLElement, guardadoEm: string | null) => {
      if (!animar || !moveu || semMovimento()) {
        f.remove();
        return;
      }
      setTimeout(() => {
        const el = guardadoEm ? quadros().find((q) => q.dataset.moldura === guardadoEm) : quadro;
        if (!el?.isConnected) {
          f.remove();
          return;
        }
        const r = lugarFinal(el);
        const chegada = guardadoEm
          ? {
              translate: `${r.left + r.width / 2 - inicio.x}px ${r.top + r.height / 2 - inicio.y}px`,
              scale: "0.1",
              opacity: 0,
            }
          : { translate: `${r.left - origem.left}px ${r.top - origem.top}px`, scale: "1", opacity: 1 };
        f.animate(chegada, { duration: 180, easing: CURVA, fill: "forwards" });
        setTimeout(() => f.remove(), 180);
      });
    };

    const fim = (aplicar: boolean, apertado = false) => {
      clearTimeout(espera);
      sairDaBorda();
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("dragstart", semArrasteNativo);
      window.removeEventListener("scroll", aoRolar, true);
      window.removeEventListener("keydown", aoTeclar, true);
      gestoAtivo.current = null;
      if (!fantasma) return;
      if (moveu || apertado) {
        const engolirClique = (ev: MouseEvent) => {
          ev.preventDefault();
          ev.stopPropagation();
        };
        window.addEventListener("click", engolirClique, { capture: true, once: true });
        const liberar = () =>
          setTimeout(() => window.removeEventListener("click", engolirClique, { capture: true }), 0);
        if (apertado) window.addEventListener("pointerup", liberar, { once: true });
        else liberar();
      }
      document.body.style.userSelect = "";
      setArrastando(null);
      setRecebendo(null);
      const final = ordemRef.current;
      const guardadoEm = aplicar ? alvo : null;
      setOrdem(null);
      if (guardadoEm) recente.current.onGuardar?.(id, guardadoEm);
      else if (aplicar && final) recente.current.onReordenar(completar(final, recente.current.itens));
      pousar(fantasma, guardadoEm);
    };
    const soltar = () => fim(true);
    const cancelar = () => fim(false);
    const aoRolar = () => {
      if (moveu) avaliar();
    };
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !fantasma) return;
      ev.preventDefault();
      ev.stopPropagation();
      fim(false, true);
    };

    gestoAtivo.current = () => fim(false);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("dragstart", semArrasteNativo);
    window.addEventListener("scroll", aoRolar, true);
    window.addEventListener("keydown", aoTeclar, true);
  };

  const iniciarTamanho = (item: T, csAtual: number, rsAtual: number, e: Evento) => {
    const grade = gradeRef.current;
    if (!grade || grade.clientWidth === 0 || gestoAtivo.current) return;
    e.preventDefault();
    e.stopPropagation();
    const passoX = (grade.clientWidth - GAP * (COLUNAS - 1)) / COLUNAS + GAP;
    const fixa = ehFixa(item);
    const minRs = minLinhas(item);
    const x0 = e.clientX;
    const y0 = e.clientY;
    let medida: Medida = { id: item.id, cs: csAtual, rs: rsAtual, fixa };
    setTamanho(medida);

    const mover = (ev: PointerEvent) => {
      const cs = limitar(csAtual + Math.round((ev.clientX - x0) / passoX), MIN_CS, MAX_CS);
      const dy = Math.round((ev.clientY - y0) / PASSO_Y);
      const rs = fixa || dy === 0 ? rsAtual : limitar(rsAtual + dy, minRs, MAX_RS);
      if (cs !== medida.cs || rs !== medida.rs) {
        medida = { id: item.id, cs, rs, fixa, mudouAltura: rs !== rsAtual };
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
        recente.current.onTamanho(item.id, medida.cs, medida.rs, medida.rs !== rsAtual);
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
  const visiveis = (ordem ? completar(ordem, itens) : itens.map((i) => i.id)).map((id) => porId.get(id)).filter((i): i is T => i !== undefined);
  const pares = aosPares(visiveis, meia);
  const medidas: Medida[] = visiveis.map((i) => {
    const ativo = tamanho?.id === i.id ? tamanho : null;
    const fixa = ehFixa(i);
    return {
      id: i.id,
      cs: ativo?.cs ?? i.cs,
      rs: fixa ? 1 : ativo && (ativo.mudouAltura || !alturaAuto) ? ativo.rs : i.rs,
      fixa,
    };
  });
  const automatica = (item: T) =>
    !!alturaAuto?.(item) && !(tamanho?.id === item.id && tamanho.mudouAltura);
  const nominal = posicionar(medidas);
  const pos = alturaAuto
    ? assentar(
        nominal,
        new Map(
          visiveis.map((item, i) => {
            const altura = automatica(item) ? alturas[item.id] : undefined;
            return [
              item.id,
              altura === undefined ? (medidas[i].rs * PASSO_Y) / UNIDADE : Math.ceil((altura + GAP) / UNIDADE),
            ];
          }),
        ),
      )
    : nominal;

  useDeslizar(
    gradeRef,
    medidas.map((m) => `${m.id}:${m.cs}:${m.rs}`).join(" "),
    [...pos].map(([id, p]) => `${id}:${p.cx}:${p.ry}:${p.rs}`).join(" "),
    animar,
  );

  return (
    <div ref={gradeRef} className={`grade ${alturaAuto ? "grade-fluida" : ""} ${meia ? "grade-pares" : ""}`}>
      {visiveis.map((item) => {
        const p = pos.get(item.id) ?? { cx: 1, ry: 1, cs: 12, rs: 2 };
        const auto = automatica(item);
        const linhas = alturaAuto ? Math.max(1, Math.round((p.rs * UNIDADE) / PASSO_Y)) : p.rs;
        return (
          <Caixa
            key={item.id}
            id={item.id}
            rotulo={rotulo(item)}
            cs={p.cs}
            rs={p.rs}
            linhas={linhas}
            auto={auto}
            meia={pares.has(item.id)}
            recebendo={recebendo === item.id}
            destaque={destaque === item.id}
            aoMedir={auto ? medir : undefined}
            cx={p.cx}
            ry={p.ry}
            semMoldura={semMoldura(item)}
            editando={editando}
            arrastando={arrastando === item.id || !!saindo?.includes(item.id)}
            redimensionando={tamanho?.id === item.id}
            segurar={segurarParaArrastar}
            onArrastarDown={(e) => iniciarOrdem(item.id, e, !editando)}
            onPegaDown={(e) => iniciarOrdem(item.id, e)}
            ajustando={ajustando === item.id}
            onAjustar={onAjustar ? () => onAjustar(ajustando === item.id ? null : item.id) : undefined}
            onAlcaDown={(e) => iniciarTamanho(item, p.cs, linhas, e)}
          >
            {conteudo(item)}
          </Caixa>
        );
      })}
    </div>
  );
}
