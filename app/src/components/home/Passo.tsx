import type { ReactNode } from "react";

export function Passo({
  rotulo,
  parado,
  aoClicar,
  children,
}: {
  rotulo: string;
  parado: boolean;
  aoClicar: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      aria-disabled={parado}
      onClick={() => !parado && aoClicar()}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent mouse:h-9 mouse:w-9"
    >
      {children}
    </button>
  );
}
