import { API_AGENDA_URL } from "../../lib/api";

export function enderecoImagem(src: string | null): string | null {
  if (!src) return src;
  const achado = src.match(/\/arquivos\/[^?#]+$/);
  return achado ? API_AGENDA_URL + achado[0] : src;
}
