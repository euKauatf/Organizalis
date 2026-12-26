import { CHAVE_NOTAS, NOTAS_PADRAO, notaVazia, type EstadoNotas, type NotaRapida } from "../components/notas-rapidas/notas";
import { ler } from "./armazenamento";
import { noAparelhoDaConta } from "./conta";

export function rascunhosComTexto(): NotaRapida[] {
  return ler<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO).notas.filter((n) => !notaVazia(n));
}

/** Copia as notas rápidas daqui para a conta que recebeu os dados, junto das que ela já tem neste aparelho. */
export function levarRascunhos(contaId: number) {
  const daqui = rascunhosComTexto();
  if (daqui.length === 0) return;
  const chave = noAparelhoDaConta(contaId, CHAVE_NOTAS);
  try {
    const la = JSON.parse(localStorage.getItem(chave) ?? "null") as EstadoNotas | null;
    const dela = la?.notas ?? [];
    const novas = daqui.filter((nota) => !dela.some((outra) => outra.id === nota.id));
    localStorage.setItem(chave, JSON.stringify({ ...NOTAS_PADRAO, ...la, notas: [...dela, ...novas] }));
  } catch {
    // Sem espaço, elas continuam onde estavam.
  }
}
