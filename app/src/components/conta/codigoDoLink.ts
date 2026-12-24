import { useSyncExternalStore } from "react";

function ouvir(avisar: () => void) {
  window.addEventListener("hashchange", avisar);
  return () => window.removeEventListener("hashchange", avisar);
}

/** O código vem depois do `#`, que o navegador não manda a nenhum servidor. */
export function useCodigoDoLink(): string {
  return useSyncExternalStore(ouvir, () => window.location.hash.slice(1));
}
