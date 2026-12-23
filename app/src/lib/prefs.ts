import { ler } from "./armazenamento";
import { ATALHO_NOTAS_PADRAO, atalhoValido, type Atalho } from "./atalhos";
import {
  ajustarContraste,
  aplicarPaleta,
  BASE,
  misturar,
  normalizarHex,
  paletaDoModo,
  TEMAS_CHAVE,
  TEMAS_EMBUTIDOS,
  TEMAS_PADRAO,
  textoSobre,
  type Modo,
  type TemaPersonalizado,
} from "./temas";

export type Tema = "light" | "dark" | "system";
export type FonteId = "fraunces" | "instrument" | "grotesk" | "outfit";
export type PosicaoMenu = "esquerda" | "direita" | "cima" | "baixo";

export interface Prefs {
  tema: Tema;
  acento: string;
  fonte: FonteId;
  menu: PosicaoMenu;
  temaId: string | null;
  atalhoNotas: Atalho;
}

export const PREFS_CHAVE = "brain-prefs";
export const MENU_RECOLHIDO_CHAVE = "organizalis-sidebar-recolhida";
export const PREFS_PADRAO: Prefs = {
  tema: "light",
  acento: "#7a3b5c",
  fonte: "fraunces",
  menu: "esquerda",
  temaId: null,
  atalhoNotas: ATALHO_NOTAS_PADRAO,
};

export const POSICOES_MENU: PosicaoMenu[] = ["esquerda", "direita", "cima", "baixo"];

export const FONTES: { id: FonteId; nome: string; familia: string; peso: number; amostra: string }[] = [
  { id: "fraunces", nome: "Fraunces", familia: '"Fraunces", Georgia, serif', peso: 600, amostra: "Agenda de hoje" },
  { id: "instrument", nome: "Instrument Serif", familia: '"Instrument Serif", Georgia, serif', peso: 400, amostra: "Agenda de hoje" },
  { id: "grotesk", nome: "Space Grotesk", familia: '"Space Grotesk", system-ui, sans-serif', peso: 600, amostra: "Agenda de hoje" },
  { id: "outfit", nome: "Outfit", familia: '"Outfit", system-ui, sans-serif', peso: 650, amostra: "Agenda de hoje" },
];

export const CORES_SUGERIDAS = [
  { nome: "Figueira", hex: "#7a3b5c" },
  { nome: "Floresta", hex: "#2f7d5b" },
  { nome: "Oceano", hex: "#2f5fa8" },
  { nome: "Coral", hex: "#c2553f" },
  { nome: "Mel", hex: "#a8801f" },
  { nome: "Rosa", hex: "#c04d7e" },
];

export function sistemaEscuro(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function modoEfetivo(tema: Tema): Modo {
  if (tema === "system") return sistemaEscuro() ? "dark" : "light";
  return tema === "dark" ? "dark" : "light";
}

export function posicaoMenu(p: Prefs): PosicaoMenu {
  return POSICOES_MENU.includes(p.menu) ? p.menu : "esquerda";
}

export function atalhoNotas(p: Prefs): Atalho {
  return atalhoValido(p.atalhoNotas) ? p.atalhoNotas : ATALHO_NOTAS_PADRAO;
}

export function temaAtivo(p: Prefs, temas: TemaPersonalizado[]): TemaPersonalizado | null {
  if (!p.temaId) return null;
  return [...TEMAS_EMBUTIDOS, ...temas].find((t) => t.id === p.temaId) ?? null;
}

export function lerPrefs(): Prefs {
  return ler<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
}

export function lerTemas(): TemaPersonalizado[] {
  return ler<TemaPersonalizado[]>(TEMAS_CHAVE, TEMAS_PADRAO);
}

export function aplicarPrefs(p: Prefs, temas: TemaPersonalizado[] = lerTemas()) {
  const raiz = document.documentElement;
  const modo = modoEfetivo(p.tema);
  const tema = temaAtivo(p, temas);
  const paleta = paletaDoModo(tema, modo);
  const superficie = paleta.superficie ?? BASE[modo].superficie;
  const escolhido = normalizarHex(p.acento) ?? PREFS_PADRAO.acento;
  const acento =
    normalizarHex(paleta.destaque) ?? (modo === "dark" ? ajustarContraste(escolhido, superficie, 3) : escolhido);
  const fonte = FONTES.find((f) => f.id === (tema?.fonte ?? p.fonte)) ?? FONTES[0];
  raiz.dataset.theme = modo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", superficie);
  aplicarPaleta(raiz, paleta);
  raiz.style.setProperty("--accent", acento);
  raiz.style.setProperty("--accent-ink", textoSobre(acento));
  if (modo === "dark") raiz.style.removeProperty("--accent-text");
  else raiz.style.setProperty("--accent-text", ajustarContraste(acento, misturar(superficie, acento, 0.13), 4.5));
  raiz.style.setProperty("--font-title", fonte.familia);
  raiz.style.setProperty("--font-title-weight", String(fonte.peso));
}
