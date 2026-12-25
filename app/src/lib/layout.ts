import { ESTUDOS_ATIVO } from "./areas";
import { ehFotoValida } from "./fotos";

export type TipoCaixa =
  | "hoje"
  | "semana"
  | "habitos"
  | "financas"
  | "anotacoes"
  | "alemao"
  | "verso"
  | "nota"
  | "atalho"
  | "texto"
  | "imagem"
  | "vazia";

export const ESTILOS_TEXTO = ["titulo", "subtitulo", "paragrafo"] as const;
export type EstiloTexto = (typeof ESTILOS_TEXTO)[number];

export interface TextoBloco {
  conteudo: string;
  estilo: EstiloTexto;
}

export const AJUSTES_IMAGEM = ["cobrir", "conter"] as const;
export type AjusteImagem = (typeof AJUSTES_IMAGEM)[number];

export interface ImagemBloco {
  src: string;
  ajuste: AjusteImagem;
  enquadre_x?: number;
  enquadre_y?: number;
}

export const ICONES_ATALHO = [
  "casa",
  "calendario",
  "carteira",
  "anotacao",
  "estudo",
  "idioma",
  "livro",
  "jogo",
  "coracao",
  "check",
  "cifrao",
  "pessoa",
  "config",
] as const;
export type IconeAtalho = (typeof ICONES_ATALHO)[number];

export const TONS_ATALHO = ["accent", "gold", "good", "ink"] as const;
export type TomAtalho = (typeof TONS_ATALHO)[number];

export interface Atalho {
  rotulo: string;
  para: string;
  icone?: IconeAtalho;
  tom?: TomAtalho;
}

export interface CaixaLayout {
  id: string;
  tipo: TipoCaixa;
  cs: number;
  rs: number;
  alturaFixa?: boolean;
  nota?: number;
  atalho?: Atalho;
  texto?: TextoBloco;
  imagem?: ImagemBloco;
}

export type Conteudo = Pick<CaixaLayout, "tipo" | "nota" | "atalho" | "texto" | "imagem">;

export const LAYOUT_CHAVE = "brain-layout";

export const TIPOS: TipoCaixa[] = [
  "hoje",
  "semana",
  "habitos",
  "financas",
  "anotacoes",
  "alemao",
  "verso",
  "nota",
  "atalho",
  "texto",
  "imagem",
  "vazia",
];

export const ROTULOS: Record<TipoCaixa, string> = {
  hoje: "Hoje",
  semana: "Próximos 7 dias",
  habitos: "Hábitos",
  financas: "Finanças do mês",
  anotacoes: "Anotações",
  alemao: "Alemão",
  verso: "Verso",
  nota: "Nota",
  atalho: "Botão",
  texto: "Texto",
  imagem: "Imagem",
  vazia: "Bloco vazio",
};

export const DESTINOS: { para: string; nome: string; icone: IconeAtalho }[] = [
  { para: "/", nome: "Hoje", icone: "casa" },
  { para: "/agenda", nome: "Agenda", icone: "calendario" },
  { para: "/habitos", nome: "Hábitos", icone: "check" },
  { para: "/financeiro", nome: "Finanças", icone: "carteira" },
  { para: "/anotacao", nome: "Anotações", icone: "anotacao" },
  ...(ESTUDOS_ATIVO
    ? [
        { para: "/estudos", nome: "Estudos", icone: "estudo" as const },
        { para: "/estudos/alemao", nome: "Alemão", icone: "idioma" as const },
      ]
    : []),
  { para: "/configuracoes", nome: "Configurações", icone: "config" },
];

export function alturaAutomatica(c: CaixaLayout): boolean {
  return !c.alturaFixa && !["atalho", "imagem", "vazia"].includes(c.tipo);
}

export function caixaDisponivel(c: CaixaLayout): boolean {
  return ESTUDOS_ATIVO || (c.tipo !== "alemao" && !c.atalho?.para.startsWith("/estudos"));
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const pontoValido = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? limitar(v, 0, 100) : undefined);

export function novoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function molduraNova(tipo: TipoCaixa, cs = 6, rs = 5): CaixaLayout {
  return { id: novoId(), tipo, cs, rs };
}

interface ModeloDef {
  id: string;
  nome: string;
  descricao: string;
  caixas: { tipo: TipoCaixa; cs: number; rs: number }[];
}

const DIA_SEM_ESTUDOS: ModeloDef = {
  id: "dia",
  nome: "Dia a dia",
  descricao: "Compromissos, finanças, próximos dias e o verso.",
  caixas: [
    { tipo: "hoje", cs: 8, rs: 6 },
    { tipo: "financas", cs: 4, rs: 5 },
    { tipo: "semana", cs: 8, rs: 6 },
    { tipo: "verso", cs: 4, rs: 7 },
  ],
};

const TODOS_MODELOS: ModeloDef[] = [
  {
    id: "dia",
    nome: "Dia a dia",
    descricao: "Compromissos, finanças, próximos dias, Alemão e o verso.",
    caixas: [
      { tipo: "hoje", cs: 8, rs: 6 },
      { tipo: "financas", cs: 4, rs: 5 },
      { tipo: "semana", cs: 8, rs: 5 },
      { tipo: "alemao", cs: 4, rs: 5 },
      { tipo: "verso", cs: 12, rs: 4 },
    ],
  },
  {
    id: "hoje-verso",
    nome: "Hoje e verso",
    descricao: "Quatro botões no topo, Hoje e próximos dias à esquerda, Finanças e o verso à direita.",
    caixas: [
      { tipo: "atalho", cs: 3, rs: 1 },
      { tipo: "atalho", cs: 3, rs: 1 },
      { tipo: "atalho", cs: 3, rs: 1 },
      { tipo: "atalho", cs: 3, rs: 1 },
      { tipo: "hoje", cs: 8, rs: 8 },
      { tipo: "financas", cs: 4, rs: 4 },
      { tipo: "verso", cs: 4, rs: 9 },
      { tipo: "semana", cs: 8, rs: 5 },
    ],
  },
  {
    id: "foco",
    nome: "Foco",
    descricao: "Quase tudo no hoje, com o verso no rodapé.",
    caixas: [
      { tipo: "hoje", cs: 7, rs: 10 },
      { tipo: "semana", cs: 5, rs: 10 },
      { tipo: "verso", cs: 12, rs: 4 },
    ],
  },
  {
    id: "estudo",
    nome: "Estudo",
    descricao: "Alemão, uma nota à sua escolha e o verso.",
    caixas: [
      { tipo: "alemao", cs: 6, rs: 6 },
      { tipo: "vazia", cs: 6, rs: 6 },
      { tipo: "verso", cs: 12, rs: 4 },
    ],
  },
  {
    id: "branco",
    nome: "Em branco",
    descricao: "Quatro blocos vazios. Você escolhe o que entra em cada um.",
    caixas: [
      { tipo: "vazia", cs: 6, rs: 5 },
      { tipo: "vazia", cs: 6, rs: 5 },
      { tipo: "vazia", cs: 6, rs: 5 },
      { tipo: "vazia", cs: 6, rs: 5 },
    ],
  },
];

export const MODELOS: ModeloDef[] = ESTUDOS_ATIVO
  ? TODOS_MODELOS
  : TODOS_MODELOS.filter((m) => m.id !== "estudo").map((m) => (m.id === "dia" ? DIA_SEM_ESTUDOS : m));

export function caixasDoModelo(id: string): CaixaLayout[] {
  const modelo = MODELOS.find((m) => m.id === id) ?? MODELOS[0];
  return modelo.caixas.map((c) => molduraNova(c.tipo, c.cs, c.rs));
}

export const CAIXAS_PADRAO: CaixaLayout[] = caixasDoModelo("dia");

export function normalizarLayout(entrada: unknown): CaixaLayout[] {
  const saida: CaixaLayout[] = [];
  if (!Array.isArray(entrada)) return saida;
  const usados = new Set<string>();

  for (const bruto of entrada) {
    if (!bruto || typeof bruto !== "object") continue;
    const c = bruto as Record<string, unknown>;
    const tipo = TIPOS.find((t) => t === c.tipo) ?? TIPOS.find((t) => t === c.id);
    if (!tipo) continue;

    let id = typeof c.id === "string" && c.id ? c.id : novoId();
    if (usados.has(id)) id = novoId();
    usados.add(id);

    const item: CaixaLayout = {
      id,
      tipo,
      cs: limitar(Math.round(Number(c.cs)) || 12, 3, 12),
      rs: limitar(Math.round(Number(c.rs)) || 5, tipo === "atalho" || tipo === "texto" ? 1 : 2, 18),
    };
    if (c.alturaFixa === true) item.alturaFixa = true;
    if (tipo === "nota" && typeof c.nota === "number") item.nota = c.nota;

    if (tipo === "texto") {
      const t = c.texto as Partial<Record<keyof TextoBloco, unknown>> | undefined;
      item.texto = {
        conteudo: typeof t?.conteudo === "string" ? t.conteudo.slice(0, 5000) : "",
        estilo: ESTILOS_TEXTO.find((e) => e === t?.estilo) ?? "paragrafo",
      };
    }

    const img = c.imagem as Partial<Record<keyof ImagemBloco, unknown>> | undefined;
    if (tipo === "imagem" && ehFotoValida(img?.src)) {
      item.imagem = { src: img.src, ajuste: AJUSTES_IMAGEM.find((a) => a === img.ajuste) ?? "cobrir" };
      const x = pontoValido(img.enquadre_x);
      const y = pontoValido(img.enquadre_y);
      if (x !== undefined && y !== undefined) Object.assign(item.imagem, { enquadre_x: x, enquadre_y: y });
    }

    const a = c.atalho as Partial<Record<keyof Atalho, unknown>> | undefined;
    if (tipo === "atalho" && a && typeof a.rotulo === "string" && typeof a.para === "string" && /^\/(?![/\\])/.test(a.para)) {
      item.atalho = {
        rotulo: a.rotulo.slice(0, 40),
        para: a.para,
        icone: ICONES_ATALHO.find((i) => i === a.icone),
        tom: TONS_ATALHO.find((t) => t === a.tom),
      };
    }
    saida.push(item);
  }
  return saida;
}
