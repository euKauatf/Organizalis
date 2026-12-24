import { useEffect, useRef, useState } from "react";

const ROLAGEM_PAROU_MS = 180;
const FOLGA = 24;

function secaoNaTela(ids: string[]): string {
  const raiz = document.documentElement;
  const visiveis = ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el && el.offsetHeight > 0);
  const ultima = visiveis.at(-1);
  if (ultima && window.scrollY > 0 && window.innerHeight + window.scrollY >= raiz.scrollHeight - 4) return ultima.id;
  const passadas = visiveis.filter(
    (el) => el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).scrollMarginTop) + FOLGA,
  );
  return (passadas.at(-1) ?? visiveis[0])?.id ?? ids[0];
}

/** A seção que está na tela, e `irPara`, que mantém marcada a escolhida até a rolagem parar. */
export function useSecaoAtiva(ids: string[]) {
  const [ativa, setAtiva] = useState(ids[0]);
  const indo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idsRef = useRef(ids);

  const segurar = () => {
    if (indo.current) clearTimeout(indo.current);
    indo.current = setTimeout(() => {
      indo.current = null;
    }, ROLAGEM_PAROU_MS);
  };

  useEffect(() => {
    const aoRolar = () => {
      if (indo.current) segurar();
      else setAtiva(secaoNaTela(idsRef.current));
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      if (indo.current) clearTimeout(indo.current);
    };
  }, []);

  const irPara = (id: string) => {
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setAtiva(id);
    segurar();
    document.getElementById(id)?.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
  };

  return { ativa, irPara };
}
