import type { SoAqui } from "../../lib/sessao";

const contar = (n: number, um: string, varios: string) => (n === 0 ? [] : [n === 1 ? um : `${n} ${varios}`]);

/** O que só existe neste aparelho, em uma frase. Vazio quando nada se perde. */
export function descreverPerda({ textos, fotos, ajustes, rascunhos }: SoAqui): string | null {
  const partes = [
    ...contar(textos, "um texto que ainda não foi enviado", "textos que ainda não foram enviados"),
    ...contar(fotos, "uma foto da tela inicial", "fotos da tela inicial"),
    ...contar(rascunhos, "um rascunho das notas rápidas", "rascunhos das notas rápidas"),
    ...contar(ajustes, "uma mudança nos ajustes", "mudanças nos ajustes"),
  ];
  if (partes.length === 0) return null;
  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  return `Só neste aparelho: ${lista}. Isso se perde.`;
}
