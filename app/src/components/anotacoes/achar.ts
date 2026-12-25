import type { ItemAnotacao } from "../../lib/types";

export interface Destaque {
  destacar: number;
  enquadrar?: boolean;
  recemCriado?: boolean;
  procurar?: string;
}

export function termosDe(busca: string): string[] {
  return semAcento(busca.normalize("NFC")).split(/\s+/).filter(Boolean);
}

export function destinoDe(item: ItemAnotacao, busca = ""): { to: string; state: Partial<Destaque> | null } {
  if (item.tipo === "arquivo" && busca) {
    const titulo = semAcento(item.titulo.normalize("NFC"));
    const soNoTitulo = termosDe(busca).every((termo) => titulo.includes(termo));
    return { to: `/anotacao/${item.id}`, state: soNoTitulo ? null : { procurar: busca } };
  }
  if (item.tipo === "pasta" || item.tipo === "arquivo") return { to: `/anotacao/${item.id}`, state: null };
  return { to: pastaDe(item), state: { destacar: item.id } };
}

export function pastaDe(item: ItemAnotacao): string {
  return item.parent_id ? `/anotacao/${item.parent_id}` : "/anotacao";
}

export function ondeFica(item: ItemAnotacao): string {
  return ["Anotações", ...(item.caminho ?? [])].join(" › ");
}

export function semAcento(texto: string): string {
  return Array.from(texto, (letra) => {
    if (letra.length > 1) return letra;
    const partes = letra.normalize("NFD");
    return (/^\p{L}\p{M}+$/u.test(partes) ? partes : letra).charAt(0).toLowerCase().charAt(0);
  }).join("");
}

export function separarAchados(texto: string, busca: string): { texto: string; achado: boolean }[] {
  const original = texto.normalize("NFC");
  const base = semAcento(original);
  const termos = termosDe(busca);
  const marcado = new Array<boolean>(original.length).fill(false);
  for (const termo of termos) {
    for (let i = base.indexOf(termo); i >= 0; i = base.indexOf(termo, i + termo.length)) {
      marcado.fill(true, i, i + termo.length);
    }
  }
  const partes: { texto: string; achado: boolean }[] = [];
  for (let inicio = 0, i = 1; i <= original.length; i++) {
    if (i < original.length && marcado[i] === marcado[inicio]) continue;
    partes.push({ texto: original.slice(inicio, i), achado: marcado[inicio] });
    inicio = i;
  }
  return partes;
}
