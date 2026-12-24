import { useId } from "react";

export function Secao({
  id,
  titulo,
  descricao,
  className = "",
  children,
}: {
  id: string;
  titulo: string;
  descricao?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const idTitulo = useId();
  return (
    <section id={id} aria-labelledby={idTitulo} className={`scroll-mt-[calc(4.25rem+env(safe-area-inset-top))] md:scroll-mt-[calc(var(--folga-topo,0px)+5rem)] lg:scroll-mt-[calc(var(--folga-topo,0px)+2.5rem)] ${className}`}>
      <div className="mb-3 px-1">
        <h2 id={idTitulo} className="section-title">
          {titulo}
        </h2>
        {descricao && <p className="mt-1 text-sm text-ink-3">{descricao}</p>}
      </div>
      <div className="@container rounded-2xl border border-line bg-surface *:border-line *:not-first:border-t">{children}</div>
    </section>
  );
}

export function Linha({
  rotulo,
  dica,
  largo,
  children,
}: {
  rotulo: string;
  dica?: React.ReactNode;
  largo?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`grid gap-3 px-5 py-4 sm:px-6 ${
        largo || !children ? "" : "@xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center @xl:gap-8"
      }`}
    >
      <div className="min-w-0">
        <p className="text-corpo font-semibold text-ink">{rotulo}</p>
        {dica && <p className="mt-0.5 text-sm text-ink-3">{dica}</p>}
      </div>
      {children && <div className="min-w-0">{children}</div>}
    </div>
  );
}

export function Interruptor({
  rotulo,
  ligado,
  aoMudar,
}: {
  rotulo: string;
  ligado: boolean;
  aoMudar: (ligado: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onClick={() => aoMudar(!ligado)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
        ligado ? "bg-accent" : "bg-surface-2 ring-1 ring-inset ring-line"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-200 ${
          ligado ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-7 items-center justify-center rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-xs font-semibold text-ink-2 shadow-[0_1px_0_var(--line)]">
      {children}
    </kbd>
  );
}
