import type { Contagem } from "../../lib/conexao";

const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function contar({ compromissos, lancamentos, anotacoes, imagens }: Contagem): string {
  return [
    quantos(compromissos, "compromisso", "compromissos"),
    quantos(lancamentos, "lançamento", "lançamentos"),
    `${quantos(anotacoes, "anotação", "anotações")} e ${quantos(imagens, "imagem", "imagens")}`,
  ].join(", ");
}
