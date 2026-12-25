import { textoPuro } from "../../lib/format";
import { enderecoImagem } from "./extensoes";

export type BlocoResumo =
  | { tipo: "titulo"; texto: string }
  | { tipo: "texto"; texto: string }
  | { tipo: "codigo"; texto: string }
  | { tipo: "formula"; texto: string }
  | { tipo: "imagem"; src: string };

const LIMITE_TEXTO = 140;

function cortar(texto: string, limite = LIMITE_TEXTO): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  return limpo.length > limite ? `${limpo.slice(0, limite).trimEnd()}…` : limpo;
}

export function resumoDoHtml(html: string | null, maximo = 6): BlocoResumo[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll('[data-type="inline-math"]').forEach((el) => {
    el.textContent = el.getAttribute("data-latex");
  });
  const blocos: BlocoResumo[] = [];
  const visitar = (el: Element) => {
    if (blocos.length >= maximo) return;
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      if (el.textContent?.trim()) blocos.push({ tipo: "titulo", texto: cortar(el.textContent, 80) });
    } else if (tag === "img") {
      const src = enderecoImagem(el.getAttribute("src"));
      if (src) blocos.push({ tipo: "imagem", src });
    } else if (tag === "pre") {
      blocos.push({ tipo: "codigo", texto: (el.textContent ?? "").split("\n").slice(0, 3).join("\n") });
    } else if (el.getAttribute("data-type") === "block-math") {
      blocos.push({ tipo: "formula", texto: el.getAttribute("data-latex") ?? "" });
    } else if (tag === "p" || tag === "blockquote" || tag === "li") {
      const src = enderecoImagem(el.querySelector("img")?.getAttribute("src") ?? null);
      if (src) blocos.push({ tipo: "imagem", src });
      else if (el.textContent?.trim()) blocos.push({ tipo: "texto", texto: cortar(el.textContent) });
    } else {
      Array.from(el.children).forEach(visitar);
    }
  };
  Array.from(doc.body.children).forEach(visitar);
  return blocos;
}

const FIM_DE_BLOCO = /<\/(?:p|h[1-6]|li|pre|td|th)>|<br[^>]*>/g;

function contarPalavras(html: string | null): number {
  const texto = textoPuro(html?.replace(FIM_DE_BLOCO, "$& ") ?? null);
  return texto ? texto.split(" ").length : 0;
}

function contar(total: number, um: string, varios: string): string {
  return `${total} ${total === 1 ? um : varios}`;
}

export function descreverConteudo(html: string | null): string {
  const palavras = contarPalavras(html);
  if (palavras > 0) return contar(palavras, "palavra", "palavras");
  if (!html) return "Em branco";
  const doc = new DOMParser().parseFromString(html, "text/html");
  const imagens = doc.querySelectorAll("img").length;
  if (imagens > 0) return contar(imagens, "imagem", "imagens");
  const formulas = doc.querySelectorAll("[data-latex]").length;
  if (formulas > 0) return contar(formulas, "fórmula", "fórmulas");
  return "Em branco";
}
