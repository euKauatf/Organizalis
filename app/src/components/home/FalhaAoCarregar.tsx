import { useInsistir } from "./insistir";

export function FalhaAoCarregar({ texto, aoTentar }: { texto: string; aoTentar: () => void }) {
  useInsistir(true, aoTentar);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p className="text-sm text-ink-3">{texto}</p>
      <button
        type="button"
        onClick={aoTentar}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline underline-offset-2 mouse:min-h-9"
      >
        Tentar de novo
      </button>
    </div>
  );
}
