import { useSyncExternalStore } from "react";

/** Páginas servidas pelo servidor com contas. */
export const NO_SITE = import.meta.env.VITE_SITE === "1";

/** No app do computador, "conta" usa o login e "banco" fala direto com o banco de dados. */
export type Modo = "conta" | "banco";

// As mesmas chaves e o mesmo começo estão em `public/tema.js`.
export const MODO_CHAVE = "organizalis-modo";
const lerModo = (): Modo => (localStorage.getItem(MODO_CHAVE) === "conta" ? "conta" : "banco");

/** Vale enquanto a página estiver aberta: trocar de modo sempre recarrega. */
export const COM_CONTA = NO_SITE || lerModo() === "conta";

/** Quem decide é o app. Devolve false se esta página abriu no outro modo e precisa recarregar. */
export function acertarModo(modo: Modo): boolean {
  if ((modo === "conta") === COM_CONTA) return true;
  localStorage.setItem(MODO_CHAVE, modo);
  return false;
}

let chaveDoApp: string | null = null;

/** O app só leva ao servidor os pedidos que trazem esta chave. */
export function guardarChaveDoApp(chave: string) {
  chaveDoApp = COM_CONTA ? chave : null;
}

export function cabecalhoDoApp(): Record<string, string> {
  return chaveDoApp ? { "X-Organizalis": chaveDoApp } : {};
}

export interface Conta {
  id: number;
  nome: string;
  email: string;
  dono: boolean;
}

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
export const contaAberta = COM_CONTA ? contaDoAparelho() : null;

export function noAparelhoDaConta(id: number, chave: string): string {
  return prefixo(id) + chave;
}

/** Nome com que um dado fica guardado neste aparelho, separado por conta. */
export function noAparelho(chave: string): string {
  return COM_CONTA ? prefixo(contaAberta?.id) + chave : chave;
}

/** Outra janela saiu, entrou com outra conta ou mudou de modo. Esta não pode gravar mais nada. */
export function contaTrocou(): boolean {
  if (!NO_SITE && (lerModo() === "conta") !== COM_CONTA) return true;
  return COM_CONTA && contaDoAparelho()?.id !== contaAberta?.id;
}

export function aoTrocarDeConta(avisar: () => void): () => void {
  const deOutraJanela = (e: StorageEvent) => {
    if ((e.key === CONTA_CHAVE || e.key === MODO_CHAVE) && contaTrocou()) avisar();
  };
  window.addEventListener("storage", deOutraJanela);
  return () => window.removeEventListener("storage", deOutraJanela);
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
