import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

export function ComMaisAbas({ atual, children }: { atual: string; children: React.ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [mais, setMais] = useState(false);

  useEffect(() => {
    const abas = caixa.current?.querySelector<HTMLElement>("[role=tablist]");
    if (!abas) return;
    const medir = () => setMais(abas.scrollWidth - abas.clientWidth - abas.scrollLeft > 8);
    const observador = new ResizeObserver(medir);
    observador.observe(abas);
    abas.addEventListener("scroll", medir, { passive: true });
    return () => {
      observador.disconnect();
      abas.removeEventListener("scroll", medir);
    };
  }, []);

  useEffect(() => {
    const abas = caixa.current?.querySelector<HTMLElement>("[role=tablist]");
    const ativa = abas?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!abas || !ativa) return;
    const a = abas.getBoundingClientRect();
    const b = ativa.getBoundingClientRect();
    abas.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [atual]);

  return (
    <div ref={caixa} className="relative max-w-full min-w-0">
      {children}
      {mais && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 flex w-16 items-center justify-end rounded-r-xl bg-linear-to-l from-surface-2 from-40% to-transparent pr-1.5 text-ink-2"
        >
          <ChevronRight size={18} />
        </span>
      )}
    </div>
  );
}
