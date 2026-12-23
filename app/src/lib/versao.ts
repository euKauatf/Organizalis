import { useSyncExternalStore } from "react";

let antigo = false;
const ouvintes = new Set<() => void>();

export function marcarAppAntigo() {
  if (antigo) return;
  antigo = true;
  ouvintes.forEach((avisar) => avisar());
}

export function useAppAntigo(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => antigo,
  );
}
