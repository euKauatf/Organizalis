import { CHAVE_NOTAS, NOTAS_PADRAO, notaVazia, type EstadoNotas, type NotaRapida } from "../components/notas-rapidas/notas";
import { ler } from "./armazenamento";

export function rascunhosComTexto(): NotaRapida[] {
  return ler<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO).notas.filter((n) => !notaVazia(n));
}
