import { useSyncExternalStore } from "react";

/** Páginas servidas pelo servidor com contas. No app e no desenvolvimento, não há login. */
export const NO_SITE = import.meta.env.VITE_SITE === "1";

export interface Conta {
  id: number;
  nome: string;
  email: string;
  dono: boolean;
}

// O mesmo nome e o mesmo começo de chave estão em `public/tema.js`.
export const CONTA_CHAVE = "organizalis-conta";
const prefixo = (id: number | undefined) => `conta-${id ?? 0}:`;

export function contaDoAparelho(): Conta | null {
  try {
    const conta = JSON.parse(localStorage.getItem(CONTA_CHAVE) ?? "null") as Partial<Conta> | null;
    if (typeof conta?.id !== "number") return null;
    return { id: conta.id, nome: String(conta.nome), email: String(conta.email), dono: conta.dono === true };
  } catch {
    return null;
  }
}

/** Vale enquanto a página estiver aberta: entrar com outra conta sempre recarrega. */
export const contaAberta = NO_SITE ? contaDoAparelho() : null;

/** Nome com que um dado fica guardado neste aparelho, separado por conta. */
export function noAparelho(chave: string): string {
  return NO_SITE ? prefixo(contaAberta?.id) + chave : chave;
}

/** Outra aba saiu ou entrou com outra conta. Esta não pode gravar mais nada. */
export function contaTrocou(): boolean {
  return NO_SITE && contaDoAparelho()?.id !== contaAberta?.id;
}

export function ehDeConta(chave: string, id?: number): boolean {
  return id === undefined ? /^conta-\d+:/.test(chave) : chave.startsWith(prefixo(id));
}

let encerrada = false;
const ouvintes = new Set<() => void>();

export function marcarSessaoEncerrada(valor: boolean) {
  if (encerrada === valor) return;
  encerrada = valor;
  ouvintes.forEach((avisar) => avisar());
  if (valor) return;
  // Voltou: quem esperava para gravar ou reler segue agora.
  window.dispatchEvent(new Event("online"));
  window.dispatchEvent(new Event("focus"));
}

export function useSessaoEncerrada(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => encerrada,
  );
}
