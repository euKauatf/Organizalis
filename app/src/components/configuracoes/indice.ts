import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

const ROLAGEM_PAROU_MS = 180;
const FOLGA = 24;

const comoRolar = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function secaoNaTela(ids: string[]): string {
  const raiz = document.documentElement;
  const visiveis = ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el && el.offsetHeight > 0);
  const ultima = visiveis.at(-1);
  if (ultima && window.scrollY > 0 && window.innerHeight + window.scrollY >= raiz.scrollHeight - 4) return ultima.id;
  const folgaDaPagina = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0;
  const passadas = visiveis.filter(
    (el) => el.getBoundingClientRect().top <= folgaDaPagina + parseFloat(getComputedStyle(el).scrollMarginTop) + FOLGA,
  );
  return (passadas.at(-1) ?? visiveis[0])?.id ?? ids[0];
}

/** A seção que está na tela, e `irPara`, que mantém marcada a escolhida até a rolagem parar. */
export function useSecaoAtiva(ids: string[]) {
  const [ativa, setAtiva] = useState(ids[0]);
  const indo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idsRef = useRef(ids);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const item = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !item) return;
    nav.scrollTo({ left: item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2, behavior: comoRolar() });
  }, [ativa]);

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

  // Endereço com a seção, como /configuracoes#dados. A chave muda a cada visita, mesmo com o mesmo endereço.
  const { hash, key: visita } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    const secao = idsRef.current.includes(id) ? document.getElementById(id) : null;
    if (!secao || secao.offsetHeight === 0) return;
    secao.scrollIntoView({ block: "start" });
    setAtiva(id);
    segurar();
  }, [hash, visita]);

  const irPara = (id: string) => {
    setAtiva(id);
    segurar();
    document.getElementById(id)?.scrollIntoView({ behavior: comoRolar(), block: "start" });
  };

  return { ativa, irPara, navRef };
}
