export interface NotaRapida {
  id: string;
  html: string;
  criada: number;
}

export interface EstadoNotas {
  aberta: boolean;
  solta: boolean;
  fixada: boolean;
  ativa: string | null;
  notas: NotaRapida[];
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export const CHAVE_NOTAS = "organizalis-notas-rapidas";

export const NOTAS_PADRAO: EstadoNotas = {
  aberta: false,
  solta: false,
  fixada: true,
  ativa: null,
  notas: [],
  x: -1,
  y: -1,
  largura: 440,
  altura: 480,
};

export function novaNota(): NotaRapida {
  return { id: crypto.randomUUID(), html: "", criada: Date.now() };
}

export function textoDaNota(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("p, h1, h2, h3, li, pre, blockquote, div").forEach((el) => el.append("\n"));
  return (doc.body.textContent ?? "").trim();
}

export function tituloDaNota(html: string): string {
  const primeira =
    textoDaNota(html)
      .split("\n")
      .find((linha) => linha.trim()) ?? "";
  return primeira.trim().slice(0, 60);
}

export function notaVazia(nota: NotaRapida): boolean {
  return !textoDaNota(nota.html) && !/<img|data-latex/.test(nota.html);
}

export function contarComTexto(notas: NotaRapida[]): number {
  return notas.filter((n) => !notaVazia(n)).length;
}

export function garantirNota(estado: EstadoNotas): EstadoNotas {
  if (estado.notas.length > 0) return estado;
  const nota = novaNota();
  return { ...estado, notas: [nota], ativa: nota.id };
}
