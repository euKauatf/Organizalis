export const CORES_ANOTACAO = [
  { nome: "Verde", hex: "#EAF1EE" },
  { nome: "Rosa", hex: "#FCE8E8" },
  { nome: "Bege", hex: "#E8DED5" },
  { nome: "Pêssego", hex: "#F7EFE8" },
  { nome: "Azul", hex: "#E8F0FE" },
  { nome: "Cinza", hex: "#F0F0F0" },
];

export const EMOJI_PASTA = "📁";

export const EMOJIS_SUGERIDOS = [
  "📝",
  "📒",
  "📚",
  "🎓",
  "💡",
  "🧠",
  "📌",
  "✅",
  "🗂️",
  "📁",
  "🧪",
  "💻",
  "🧮",
  "📐",
  "🔬",
  "🌍",
  "🎨",
  "🎵",
  "💰",
  "🏋️",
  "🍳",
  "✈️",
  "❤️",
  "⭐",
];

export function primeiroEmoji(texto: string): string {
  const segmentos = new Intl.Segmenter("pt-BR", { granularity: "grapheme" }).segment(texto.trim());
  const primeiro = segmentos[Symbol.iterator]().next().value;
  if (!primeiro) return "";
  return [...primeiro.segment].length <= 10 ? primeiro.segment : "";
}
