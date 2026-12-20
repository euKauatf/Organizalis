import { useSyncExternalStore } from "react";

let ativo = false;
const ouvintes = new Set<() => void>();

export function definirModoFoco(valor: boolean) {
  if (ativo === valor) return;
  ativo = valor;
  ouvintes.forEach((ouvir) => ouvir());
}

function assinar(ouvir: () => void) {
  ouvintes.add(ouvir);
  return () => {
    ouvintes.delete(ouvir);
  };
}

export function useModoFoco() {
  return useSyncExternalStore(assinar, () => ativo);
}
