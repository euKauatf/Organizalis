import { api } from "../../lib/api";
import { textoPuro } from "../../lib/format";
import type { ItemAnotacao } from "../../lib/types";
import { criarCaneta, esperarGravacoes, notaMudou } from "./caneta";
import { vaiDepois } from "./useAvisosDaNota";

export function tituloDoCartao(conteudo: string): string {
  return textoPuro(conteudo).slice(0, 80) || "Texto";
}

export interface Troca {
  antes: string;
  igual: boolean;
  /** A nota mudou em outro lugar nesse instante, e o texto ficou numa cópia. */
  separou: boolean;
  /** Sem resposta do servidor: o texto ficou no aparelho e entra quando a conexão voltar. */
  depois: boolean;
}

/** Põe o texto de uma versão no lugar do atual, que fica guardado no histórico. */
export async function trocarTexto(id: number, conteudo: string): Promise<Troca> {
  await esperarGravacoes();
  const nota = await api<ItemAnotacao>(`/api/anotacoes/${id}`);
  const antes = nota.conteudo ?? "";
  if (antes === conteudo) return { antes, igual: true, separou: false, depois: false };
  const caneta = criarCaneta(nota);
  try {
    const gravacao = await caneta.gravar({
      conteudo,
      ...(nota.tipo === "texto" && { titulo: tituloDoCartao(conteudo) }),
      guardar_antes: true,
    });
    notaMudou();
    return { antes, igual: false, separou: gravacao?.separou ?? false, depois: false };
  } catch (falha) {
    if (!vaiDepois(falha, caneta)) throw falha;
    return { antes, igual: false, separou: false, depois: true };
  }
}
