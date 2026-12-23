import { api } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

export const NOTA_MUDOU = "anotacao-mudou";
export const entreJanelas = new BroadcastChannel("organizalis-anotacoes");

export function notaMudou() {
  window.dispatchEvent(new Event(NOTA_MUDOU));
  entreJanelas.postMessage(NOTA_MUDOU);
}

interface Resposta {
  id: number;
  versao: number;
  copia: boolean;
  titulo?: string;
  na_lixeira?: boolean;
}

export interface Gravacao extends Resposta {
  separou: boolean;
}

export interface Caneta {
  gravar: (campos: Partial<ItemAnotacao>, aoSair?: boolean) => Promise<Gravacao | null>;
  acompanhar: (versao: number | undefined) => boolean;
  separada: () => boolean;
  vez: () => number;
}

const emAndamento = new Set<Promise<unknown>>();
const naFila = new Set<() => void>();

window.addEventListener("pagehide", () => naFila.forEach((enviarJa) => enviarJa()));

export async function esperarGravacoes(): Promise<void> {
  await Promise.allSettled(emAndamento);
}

export function criarCaneta(item: ItemAnotacao): Caneta {
  const gravador = crypto.randomUUID();
  let alvo = { id: item.id, versao: item.versao };
  let ultima = 0;
  let abertas = 0;
  let fila: Promise<unknown> = Promise.resolve();

  const enviar = async (campos: Partial<ItemAnotacao>, vez: number, aoSair: boolean) => {
    const temTexto = campos.conteudo !== undefined;
    if (temTexto && vez !== ultima) return null;
    const resposta = await api<Resposta>(`/api/anotacoes/${alvo.id}`, {
      method: "PUT",
      body: temTexto ? { ...campos, versao: alvo.versao, gravador, vez } : campos,
      aoSair,
    });
    const separou = resposta.copia && alvo.id !== resposta.id;
    if (temTexto) alvo = { id: resposta.id, versao: resposta.versao };
    return { ...resposta, separou };
  };

  const esperarNaFila = async (campos: Partial<ItemAnotacao>, vez: number) => {
    const enviarJa = () => void enviar(campos, vez, true).catch(() => {});
    naFila.add(enviarJa);
    await fila;
    naFila.delete(enviarJa);
    return enviar(campos, vez, false);
  };

  return {
    gravar: (campos, aoSair = false) => {
      const vez = campos.conteudo === undefined ? ultima : ++ultima;
      const pedido = aoSair ? enviar(campos, vez, true) : esperarNaFila(campos, vez);
      fila = Promise.allSettled([fila, pedido]);
      emAndamento.add(pedido);
      abertas += 1;
      const terminar = () => {
        abertas -= 1;
        emAndamento.delete(pedido);
      };
      pedido.then(terminar, terminar);
      return pedido;
    },
    acompanhar: (versao) => {
      if (versao === undefined || abertas > 0 || alvo.id !== item.id || versao <= (alvo.versao ?? 0)) return false;
      alvo = { id: item.id, versao };
      return true;
    },
    separada: () => alvo.id !== item.id,
    vez: () => ultima,
  };
}

export async function juntarAoFim(id: number, html: string): Promise<void> {
  await esperarGravacoes();
  await api(`/api/anotacoes/${id}/juntar`, { method: "PUT", body: { conteudo: html }, umaVez: true });
  notaMudou();
}
