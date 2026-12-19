import { ler } from "./armazenamento";

export type Tema = "light" | "dark";
export type FonteId = "fraunces" | "instrument" | "grotesk" | "outfit";

export interface Prefs {
  tema: Tema;
  acento: string;
  fonte: FonteId;
}

export const PREFS_CHAVE = "brain-prefs";
export const PREFS_PADRAO: Prefs = { tema: "light", acento: "#7a3b5c", fonte: "fraunces" };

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

export function luminancia(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

export function lerPrefs(): Prefs {
  return ler<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
}

export function aplicarPrefs(p: Prefs) {
  const raiz = document.documentElement;
  const acento = /^#[0-9a-f]{6}$/i.test(p.acento) ? p.acento : PREFS_PADRAO.acento;
  const fonte = FONTES.find((f) => f.id === p.fonte) ?? FONTES[0];
  raiz.dataset.theme = p.tema === "dark" ? "dark" : "light";
  raiz.style.setProperty("--accent", acento);
  raiz.style.setProperty("--accent-ink", luminancia(acento) > 0.32 ? "#111111" : "#ffffff");
  raiz.style.setProperty("--font-title", fonte.familia);
  raiz.style.setProperty("--font-title-weight", String(fonte.peso));
}
