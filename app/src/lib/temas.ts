import type { FonteId } from "./prefs";

export type Modo = "light" | "dark";

export const CORES = [
  { chave: "fundo", variavel: "--bg", nome: "Fundo" },
  { chave: "superficie", variavel: "--surface", nome: "Superfície" },
  { chave: "superficie_2", variavel: "--surface-2", nome: "Superfície 2" },
  { chave: "linha", variavel: "--line", nome: "Linhas" },
  { chave: "texto", variavel: "--ink", nome: "Texto" },
  { chave: "texto_2", variavel: "--ink-2", nome: "Texto 2" },
  { chave: "texto_3", variavel: "--ink-3", nome: "Texto 3" },
  { chave: "destaque", variavel: "--accent", nome: "Destaque" },
  { chave: "sucesso", variavel: "--good", nome: "Sucesso", suave: "--good-soft", tinta: "--good-ink" },
  { chave: "alerta", variavel: "--gold", nome: "Alerta", suave: "--gold-soft", tinta: "--gold-ink" },
  { chave: "perigo", variavel: "--bad", nome: "Perigo", suave: "--bad-soft", tinta: "--bad-ink" },
  { chave: "verso", variavel: "--leaf", nome: "Cartão do verso" },
  { chave: "texto_verso", variavel: "--leaf-ink", nome: "Texto do verso" },
] as const;

export type ChaveCor = (typeof CORES)[number]["chave"];
export type Paleta = Partial<Record<ChaveCor, string>>;

export interface TemaPersonalizado {
  id: string;
  nome: string;
  autor?: string;
  fonte?: FonteId;
  claro?: Paleta;
  escuro?: Paleta;
}

export const TEMAS_CHAVE = "organizalis-temas";
export const TEMAS_PADRAO: TemaPersonalizado[] = [];
export const LIMITE_TEMAS = 30;

export const BASE: Record<Modo, Record<ChaveCor, string>> = {
  light: {
    fundo: "#f7f7f8",
    superficie: "#ffffff",
    superficie_2: "#efeff1",
    linha: "#e2e2e6",
    texto: "#0f0f0f",
    texto_2: "#505058",
    texto_3: "#6b6b75",
    destaque: "#7a3b5c",
    sucesso: "#1f7a4d",
    alerta: "#946100",
    perigo: "#b03225",
    verso: "#212121",
    texto_verso: "#ffffff",
  },
  dark: {
    fundo: "#0f0f0f",
    superficie: "#1c1c1c",
    superficie_2: "#2a2a2a",
    linha: "#3a3a3a",
    texto: "#f1f1f1",
    texto_2: "#aaaaaa",
    texto_3: "#969696",
    destaque: "#7a3b5c",
    sucesso: "#6fd39a",
    alerta: "#e0b04a",
    perigo: "#ff7a6b",
    verso: "#282828",
    texto_verso: "#f1f1f1",
  },
};

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizarHex(valor: unknown): string | null {
  if (typeof valor !== "string" || !HEX.test(valor.trim())) return null;
  const v = valor.trim().toLowerCase();
  return v.length === 4 ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}` : v;
}

export function luminancia(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function textoSobre(fundo: string): string {
  return contraste(fundo, "#ffffff") >= contraste(fundo, "#111111") ? "#ffffff" : "#111111";
}

export function misturar(de: string, para: string, parte: number): string {
  const a = parseInt(de.slice(1), 16);
  const b = parseInt(para.slice(1), 16);
  const canais = [16, 8, 0].map((d) => Math.round(((a >> d) & 255) * (1 - parte) + ((b >> d) & 255) * parte));
  return `#${canais.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function ajustarContraste(cor: string, fundo: string, minimo: number): string {
  const alvo = luminancia(fundo) < 0.18 ? "#ffffff" : "#000000";
  for (let passo = 0; passo < 25; passo++) {
    const tentativa = misturar(cor, alvo, passo / 25);
    if (contraste(tentativa, fundo) >= minimo) return tentativa;
  }
  return alvo;
}

export function paletaDoModo(tema: TemaPersonalizado | null | undefined, modo: Modo): Paleta {
  return (modo === "dark" ? tema?.escuro : tema?.claro) ?? {};
}

export function aplicarPaleta(raiz: HTMLElement, paleta: Paleta) {
  for (const cor of CORES) {
    if (cor.chave === "destaque") continue;
    const valor = paleta[cor.chave];
    if (valor) {
      raiz.style.setProperty(cor.variavel, valor);
      if ("suave" in cor) raiz.style.setProperty(cor.suave, `color-mix(in srgb, ${valor} 18%, var(--surface))`);
      if ("tinta" in cor) raiz.style.setProperty(cor.tinta, textoSobre(valor));
    } else {
      raiz.style.removeProperty(cor.variavel);
      if ("suave" in cor) raiz.style.removeProperty(cor.suave);
      if ("tinta" in cor) raiz.style.removeProperty(cor.tinta);
    }
  }
}

function lerPaleta(bruto: unknown, rotulo: string, avisos: string[]): Paleta | undefined {
  if (bruto === undefined || bruto === null) return undefined;
  if (typeof bruto !== "object" || Array.isArray(bruto)) {
    throw new Error(`"${rotulo}" precisa ser um objeto com as cores.`);
  }
  const paleta: Paleta = {};
  const ignoradas: string[] = [];
  for (const [chave, valor] of Object.entries(bruto)) {
    const cor = CORES.find((c) => c.chave === chave);
    if (!cor) {
      ignoradas.push(chave);
      continue;
    }
    const hex = normalizarHex(valor);
    if (!hex) throw new Error(`A cor "${chave}" do modo ${rotulo} não é um hex válido, como #1a1a1a.`);
    paleta[cor.chave] = hex;
  }
  if (ignoradas.length) avisos.push(`Ignorei cores que o app não conhece no modo ${rotulo}: ${ignoradas.join(", ")}.`);
  return Object.keys(paleta).length ? paleta : undefined;
}

function texto(valor: unknown, limite: number): string {
  return typeof valor === "string" ? valor.trim().slice(0, limite).trim() : "";
}

export function lerArquivoTema(
  conteudo: string,
  fontes: readonly string[],
): { tema: Omit<TemaPersonalizado, "id">; avisos: string[] } {
  let dados: unknown;
  try {
    dados = JSON.parse(conteudo);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new Error("O arquivo não tem o formato de um tema.");
  }
  const d = dados as Record<string, unknown>;
  const nome = texto(d.nome, 40);
  if (!nome) throw new Error('O tema precisa de um "nome".');

  const avisos: string[] = [];
  const claro = lerPaleta(d.claro, "claro", avisos);
  const escuro = lerPaleta(d.escuro, "escuro", avisos);
  if (!claro && !escuro) throw new Error('O tema precisa de cores em "claro", em "escuro" ou nos dois.');

  let fonte: FonteId | undefined;
  if (d.fonte !== undefined) {
    if (typeof d.fonte === "string" && fontes.includes(d.fonte)) fonte = d.fonte as FonteId;
    else avisos.push(`Fonte desconhecida ignorada. Use uma destas: ${fontes.join(", ")}.`);
  }

  for (const [modo, paleta] of [
    ["claro", claro],
    ["escuro", escuro],
  ] as const) {
    if (!paleta) continue;
    const base = BASE[modo === "claro" ? "light" : "dark"];
    const tinta = paleta.texto ?? base.texto;
    const fundo = paleta.superficie ?? base.superficie;
    if (contraste(tinta, fundo) < 4.5) {
      avisos.push(`No modo ${modo}, o texto tem pouco contraste com as superfícies e pode ficar difícil de ler.`);
    }
  }

  const autor = texto(d.autor, 40);
  return { tema: { nome, ...(autor ? { autor } : {}), ...(fonte ? { fonte } : {}), claro, escuro }, avisos };
}

export function arquivoDoTema(tema: Omit<TemaPersonalizado, "id">): string {
  return JSON.stringify(
    {
      organizalis: "tema",
      versao: 1,
      nome: tema.nome,
      ...(tema.autor !== undefined ? { autor: tema.autor } : {}),
      ...(tema.fonte ? { fonte: tema.fonte } : {}),
      ...(tema.claro ? { claro: tema.claro } : {}),
      ...(tema.escuro ? { escuro: tema.escuro } : {}),
    },
    null,
    2,
  );
}

export function modeloDeTema(acento: string, fonte: FonteId): Omit<TemaPersonalizado, "id"> {
  return {
    nome: "Meu tema",
    autor: "",
    fonte,
    claro: { ...BASE.light, destaque: acento },
    escuro: { ...BASE.dark, destaque: acento },
  };
}

export function nomeDoArquivo(nome: string): string {
  const base = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "tema"}.organizalis-tema.json`;
}

export function baixarArquivo(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const TEMAS_EMBUTIDOS: TemaPersonalizado[] = [
  {
    id: "embutido-sepia",
    nome: "Sépia",
    claro: {
      fundo: "#f4ecdf",
      superficie: "#fbf6ee",
      superficie_2: "#efe4d2",
      linha: "#e0d2bc",
      texto: "#2b2118",
      texto_2: "#5c4c3c",
      texto_3: "#6f5d4a",
      destaque: "#94552a",
      verso: "#3a2c20",
      texto_verso: "#fbf6ee",
    },
    escuro: {
      fundo: "#17120d",
      superficie: "#221b14",
      superficie_2: "#2e251c",
      linha: "#3d3226",
      texto: "#f1e6d6",
      texto_2: "#c2b29c",
      texto_3: "#a3927c",
      destaque: "#c98a55",
      verso: "#2e251c",
      texto_verso: "#f1e6d6",
    },
  },
  {
    id: "embutido-nordico",
    nome: "Nórdico",
    claro: {
      fundo: "#f2f5f8",
      superficie: "#ffffff",
      superficie_2: "#e8edf3",
      linha: "#d9e0e8",
      texto: "#0f1720",
      texto_2: "#44515f",
      texto_3: "#5d6b7a",
      destaque: "#2f5fa8",
      verso: "#1c2633",
      texto_verso: "#ffffff",
    },
    escuro: {
      fundo: "#0d131a",
      superficie: "#151d27",
      superficie_2: "#1e2834",
      linha: "#2b3745",
      texto: "#e8eef5",
      texto_2: "#a7b4c3",
      texto_3: "#8796a8",
      destaque: "#5b8cff",
      verso: "#1e2834",
      texto_verso: "#e8eef5",
    },
  },
  {
    id: "embutido-floresta",
    nome: "Floresta",
    claro: {
      fundo: "#f1f4ef",
      superficie: "#fbfcfa",
      superficie_2: "#e5ebe1",
      linha: "#d5ddcf",
      texto: "#142016",
      texto_2: "#455546",
      texto_3: "#5b6b5b",
      destaque: "#2a7352",
      verso: "#1d2b20",
      texto_verso: "#fbfcfa",
    },
    escuro: {
      fundo: "#0d130f",
      superficie: "#151d17",
      superficie_2: "#1e2820",
      linha: "#2b382d",
      texto: "#e6efe7",
      texto_2: "#a9b8aa",
      texto_3: "#8a9b8a",
      destaque: "#4fae80",
      verso: "#1e2820",
      texto_verso: "#e6efe7",
    },
  },
  {
    id: "embutido-lavanda",
    nome: "Lavanda",
    claro: {
      fundo: "#f5f3fa",
      superficie: "#ffffff",
      superficie_2: "#ece8f5",
      linha: "#ddd7ec",
      texto: "#1a1526",
      texto_2: "#4f4763",
      texto_3: "#6a6180",
      destaque: "#6b4fbb",
      verso: "#241d33",
      texto_verso: "#ffffff",
    },
    escuro: {
      fundo: "#110e18",
      superficie: "#1a1624",
      superficie_2: "#241f31",
      linha: "#332c44",
      texto: "#ece8f6",
      texto_2: "#b3aac8",
      texto_3: "#958baa",
      destaque: "#9b82e8",
      verso: "#241f31",
      texto_verso: "#ece8f6",
    },
  },
  {
    id: "embutido-terracota",
    nome: "Terracota",
    claro: {
      fundo: "#f8f1ec",
      superficie: "#fffaf6",
      superficie_2: "#f1e4da",
      linha: "#e6d3c5",
      texto: "#2a1a14",
      texto_2: "#5e4538",
      texto_3: "#765b4c",
      destaque: "#b04a35",
      verso: "#3a2219",
      texto_verso: "#fffaf6",
    },
    escuro: {
      fundo: "#160f0c",
      superficie: "#211713",
      superficie_2: "#2d201a",
      linha: "#3d2c24",
      texto: "#f3e7e0",
      texto_2: "#c6aea2",
      texto_3: "#a68b7e",
      destaque: "#e07a5f",
      verso: "#2d201a",
      texto_verso: "#f3e7e0",
    },
  },
  {
    id: "embutido-alto-contraste",
    nome: "Alto contraste",
    claro: {
      fundo: "#ffffff",
      superficie: "#ffffff",
      superficie_2: "#f0f0f0",
      linha: "#767676",
      texto: "#000000",
      texto_2: "#1f1f1f",
      texto_3: "#3d3d3d",
      destaque: "#0040c0",
      sucesso: "#0a6b35",
      alerta: "#7a5200",
      perigo: "#a3150a",
      verso: "#000000",
      texto_verso: "#ffffff",
    },
    escuro: {
      fundo: "#000000",
      superficie: "#0a0a0a",
      superficie_2: "#1a1a1a",
      linha: "#8a8a8a",
      texto: "#ffffff",
      texto_2: "#e6e6e6",
      texto_3: "#c4c4c4",
      destaque: "#8ab4ff",
      sucesso: "#6fe3a0",
      alerta: "#ffd166",
      perigo: "#ff8a80",
      verso: "#1a1a1a",
      texto_verso: "#ffffff",
    },
  },
];
