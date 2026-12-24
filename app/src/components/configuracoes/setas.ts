import type { KeyboardEvent } from "react";

const PASSOS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function escolherComSetas(e: KeyboardEvent<HTMLElement>) {
  const passo = PASSOS[e.key];
  if (!passo) return;
  const opcoes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]:not(:disabled)"));
  const atual = opcoes.findIndex((o) => o === document.activeElement);
  if (atual < 0) return;
  e.preventDefault();
  const destino = opcoes[(atual + passo + opcoes.length) % opcoes.length];
  destino.focus();
  destino.click();
}
