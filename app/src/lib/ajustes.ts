import { CHAVE_NOTAS, NOTAS_PADRAO, notaVazia, type EstadoNotas, type NotaRapida } from "../components/notas-rapidas/notas";
import { rascunhosComTexto } from "./rascunhos";
import { gravarTextos, ler, lerTextos, type TextoSalvo } from "./armazenamento";
import { atalhoReservado, atalhoValido } from "./atalhos";
import { MODO_FINANCAS_CHAVE, type ModoFinancas } from "./financas";
import {
  ehFotoGuardada,
  ehFotoValida,
  fotoComoDados,
  guardarCopia,
  guardarFoto,
  lerCopia,
  lerDados,
} from "./fotos";
import { CAIXAS_PADRAO, caixaDisponivel, LAYOUT_CHAVE, normalizarLayout, type CaixaLayout } from "./layout";
import { FONTES, lerPrefs, lerTemas, POSICOES_MENU, PREFS_CHAVE, type Prefs, type Tema } from "./prefs";
import {
  COMECOS_SEMANA,
  lerComecoSemana,
  lerVisaoAgenda,
  normalizarPrefsAgenda,
  PREFS_AGENDA_CHAVE,
  PREFS_AGENDA_PADRAO,
  VISOES_AGENDA,
  type PrefsAgenda,
} from "./prefsAgenda";
import {
  LIMITE_TEMAS,
  lerArquivoTema,
  normalizarHex,
  TEMAS_CHAVE,
  TEMAS_EMBUTIDOS,
  type TemaPersonalizado,
} from "./temas";
import { ORIENTACAO_VERSO_CHAVE, VERSO_CHAVE, VERSO_PADRAO, type OrientacaoVerso, type Verso } from "./verso";

const VERSAO = 1;
const MODOS_TEMA: Tema[] = ["light", "dark", "system"];
const DISPOSICOES: Record<OrientacaoVerso, string> = { vertical: "Foto em cima", horizontal: "Foto ao lado" };
const MODOS_FINANCAS: Record<ModoFinancas, string> = { basico: "Básico", avancado: "Avançado" };

const ROTULOS: Record<string, string> = {
  [PREFS_CHAVE]: "Aparência e atalho",
  [TEMAS_CHAVE]: "Temas importados",
  [LAYOUT_CHAVE]: "Tela inicial",
  [VERSO_CHAVE]: "Verso",
  [ORIENTACAO_VERSO_CHAVE]: "Disposição do verso",
  [PREFS_AGENDA_CHAVE]: "Agenda",
  [MODO_FINANCAS_CHAVE]: "Modo das Finanças",
  [CHAVE_NOTAS]: "Rascunhos das notas rápidas",
};

const CAMPOS_PREFS: { chave: keyof Prefs; nome: string }[] = [
  { chave: "tema", nome: "modo claro ou escuro" },
  { chave: "temaId", nome: "tema de cores" },
  { chave: "acento", nome: "cor de destaque" },
  { chave: "fonte", nome: "fonte dos títulos" },
  { chave: "menu", nome: "posição do menu" },
  { chave: "atalhoNotas", nome: "atalho das notas rápidas" },
];

export const LIMITE_ARQUIVO_AJUSTES = 100 * 1024 * 1024;

export interface ArquivoAjustes {
  exportadoEm: Date | null;
  preferencias?: Partial<Prefs>;
  temas?: TemaPersonalizado[];
  blocos?: CaixaLayout[];
  verso?: Verso;
  versoDisposicao?: OrientacaoVerso;
  agenda?: Partial<PrefsAgenda>;
  financasModo?: ModoFinancas;
  rascunhos?: NotaRapida[];
  caminhos: Map<string, string>;
  avisos: string[];
}

export interface AjustesMontados {
  texto: string;
  semFoto: number;
}

export interface Mudanca {
  rotulo: string;
  detalhe: string;
}

export interface Comparacao {
  mudancas: Mudanca[];
  avisos: string[];
  valores: Record<string, unknown>;
  rascunhos: NotaRapida[];
}

type Objeto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Objeto {
  return !!valor && typeof valor === "object" && !Array.isArray(valor);
}

function plural(quantos: number, um: string, varios: string): string {
  return `${quantos} ${quantos === 1 ? um : varios}`;
}

function juntar(itens: string[]): string {
  const texto = itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function prefsAgendaDaqui(): PrefsAgenda {
  return normalizarPrefsAgenda(ler<PrefsAgenda>(PREFS_AGENDA_CHAVE, PREFS_AGENDA_PADRAO));
}

function blocosDaqui(): CaixaLayout[] {
  return normalizarLayout(ler<unknown>(LAYOUT_CHAVE, CAIXAS_PADRAO));
}

async function trocarFotos(
  blocos: CaixaLayout[],
  verso: Verso,
  trocar: (src: string) => Promise<string | null>,
): Promise<{ blocos: CaixaLayout[]; verso: Verso }> {
  const novos: CaixaLayout[] = [];
  for (const bloco of blocos) {
    const src = bloco.imagem && (await trocar(bloco.imagem.src));
    novos.push(bloco.imagem ? { ...bloco, imagem: src ? { ...bloco.imagem, src } : undefined } : bloco);
  }
  return { blocos: novos, verso: { ...verso, imagem: verso.imagem && (await trocar(verso.imagem)) } };
}

/** Põe as fotos dentro do arquivo. Em `semFoto`, quantas não deram para ler. */
async function embutirFotos(blocos: CaixaLayout[], verso: Verso, semDados: (src: string) => string | null) {
  let semFoto = 0;
  const comFotos = await trocarFotos(blocos, verso, async (src) => {
    if (!ehFotoGuardada(src)) return src;
    const dados = await fotoComoDados(src);
    if (!dados) semFoto += 1;
    return dados ?? semDados(src);
  });
  return { ...comFotos, semFoto };
}

/** Cópia dos ajustes que estão no banco, antes de trocá-los. Foto que não abriu fica só com o caminho. */
export async function copiarComFotos(campos: Record<string, unknown>): Promise<AjustesMontados> {
  const blocos = Array.isArray(campos.blocos) ? (campos.blocos as CaixaLayout[]) : [];
  const verso = ehObjeto(campos.verso) ? { ...VERSO_PADRAO, ...campos.verso } : VERSO_PADRAO;
  const prontos = await embutirFotos(blocos, verso, (src) => src);
  const texto = JSON.stringify(
    {
      ...campos,
      ...(campos.blocos !== undefined && { blocos: prontos.blocos }),
      ...(campos.verso !== undefined && { verso: prontos.verso }),
    },
    null,
    2,
  );
  return { texto, semFoto: prontos.semFoto };
}

export async function montarArquivoAjustes(comRascunhos: boolean): Promise<AjustesMontados> {
  const { blocos, verso, semFoto } = await embutirFotos(
    blocosDaqui(),
    ler<Verso>(VERSO_CHAVE, VERSO_PADRAO),
    () => null,
  );
  const texto = JSON.stringify(
    {
      organizalis: "ajustes",
      versao: VERSAO,
      exportado_em: new Date().toISOString(),
      preferencias: lerPrefs(),
      temas: lerTemas(),
      blocos,
      verso,
      verso_disposicao: ler<OrientacaoVerso>(ORIENTACAO_VERSO_CHAVE, "vertical"),
      agenda: prefsAgendaDaqui(),
      financas_modo: ler<ModoFinancas>(MODO_FINANCAS_CHAVE, "basico"),
      ...(comRascunhos ? { rascunhos: rascunhosComTexto() } : {}),
    },
    null,
    2,
  );
  if (new Blob([texto]).size > LIMITE_ARQUIVO_AJUSTES) {
    throw new Error("As fotos deixaram o arquivo grande demais. Tire algumas da tela inicial e exporte de novo.");
  }
  return { texto, semFoto };
}

function lerPreferencias(bruto: unknown, avisos: string[]): Partial<Prefs> | undefined {
  if (!ehObjeto(bruto)) {
    avisos.push("A aparência do arquivo não pôde ser lida e ficou de fora.");
    return undefined;
  }
  const p: Partial<Prefs> = {};
  const tema = MODOS_TEMA.find((t) => t === bruto.tema);
  const acento = normalizarHex(bruto.acento);
  const fonte = FONTES.find((f) => f.id === bruto.fonte);
  const menu = POSICOES_MENU.find((m) => m === bruto.menu);
  const atalho = bruto.atalhoNotas;
  if (tema) p.tema = tema;
  if (acento) p.acento = acento;
  if (fonte) p.fonte = fonte.id;
  if (menu) p.menu = menu;
  if (bruto.temaId === null || typeof bruto.temaId === "string") p.temaId = bruto.temaId;
  if (atalhoValido(atalho) && !atalhoReservado(atalho)) {
    p.atalhoNotas = { ctrl: atalho.ctrl, alt: atalho.alt, shift: atalho.shift, codigo: atalho.codigo };
  }
  const perdidos = CAMPOS_PREFS.filter((c) => bruto[c.chave] !== undefined && p[c.chave] === undefined);
  if (perdidos.length) {
    avisos.push(`Continua como está aqui, porque o valor do arquivo não serve: ${perdidos.map((c) => c.nome).join(", ")}.`);
  }
  return p;
}

function lerListaTemas(bruto: unknown, avisos: string[]): TemaPersonalizado[] | undefined {
  if (!Array.isArray(bruto)) {
    avisos.push("Os temas importados do arquivo não puderam ser lidos e ficaram de fora.");
    return undefined;
  }
  const fontes = FONTES.map((f) => f.id);
  const temas = new Map<string, TemaPersonalizado>();
  let invalidos = 0;
  for (const item of bruto) {
    try {
      const id = ehObjeto(item) ? item.id : undefined;
      if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) || TEMAS_EMBUTIDOS.some((t) => t.id === id)) {
        throw new Error("id inválido");
      }
      temas.set(id, { ...lerArquivoTema(JSON.stringify(item), fontes).tema, id });
    } catch {
      invalidos += 1;
    }
  }
  if (invalidos) avisos.push(`${plural(invalidos, "tema importado estava estragado e ficou", "temas importados estavam estragados e ficaram")} de fora.`);
  return [...temas.values()];
}

function manteveConteudo(bruto: Objeto, bloco: CaixaLayout): boolean {
  const { tipo } = bloco;
  if (tipo === "texto") return bruto.texto == null || (ehObjeto(bruto.texto) && typeof bruto.texto.conteudo === "string");
  if (tipo !== "imagem" && tipo !== "atalho" && tipo !== "nota") return true;
  return bruto[tipo] == null || bloco[tipo] !== undefined;
}

function lerBlocos(bruto: unknown, avisos: string[]): CaixaLayout[] | undefined {
  const blocos = normalizarLayout(bruto);
  const completo =
    Array.isArray(bruto) &&
    blocos.length === bruto.length &&
    blocos.every((bloco, i) => manteveConteudo(bruto[i] as Objeto, bloco));
  if (completo && blocos.some(caixaDisponivel)) return blocos;
  avisos.push(
    completo
      ? "O arquivo não tem blocos para a tela inicial. Os daqui continuam como estão."
      : "Os blocos da tela inicial estavam estragados no arquivo. Os daqui continuam como estão.",
  );
  return undefined;
}

function lerVerso(bruto: unknown, avisos: string[]): Verso | undefined {
  if (ehObjeto(bruto) && typeof bruto.texto === "string" && bruto.texto.trim() && typeof bruto.referencia === "string") {
    const { texto, referencia, imagem } = bruto;
    if (imagem === null || ehFotoValida(imagem)) {
      return { texto, referencia, imagem };
    }
  }
  avisos.push("O verso estava estragado no arquivo. O daqui continua como está.");
  return undefined;
}

function lerPreferenciasAgenda(bruto: unknown, avisos: string[]): Partial<PrefsAgenda> | undefined {
  const dados: Objeto = ehObjeto(bruto) ? bruto : {};
  const visao = lerVisaoAgenda(dados.visao);
  const comecoSemana = lerComecoSemana(dados.comecoSemana);
  const perdeu =
    !ehObjeto(bruto) ||
    (dados.visao !== undefined && !visao) ||
    (dados.comecoSemana !== undefined && !comecoSemana);
  if (perdeu) avisos.push("Parte das opções da Agenda não pôde ser lida. O que faltou continua como está aqui.");
  if (!visao && !comecoSemana) return undefined;
  return { ...(visao ? { visao } : {}), ...(comecoSemana ? { comecoSemana } : {}) };
}

function lerRascunhos(bruto: unknown, avisos: string[]): NotaRapida[] | undefined {
  const lista: unknown[] = Array.isArray(bruto) ? bruto : [];
  const notas = lista.flatMap((n) =>
    ehObjeto(n) && typeof n.id === "string" && n.id && typeof n.html === "string"
      ? [{ id: n.id, html: n.html, criada: typeof n.criada === "number" ? n.criada : Date.now() }]
      : [],
  );
  if (!Array.isArray(bruto) || notas.length < lista.length) {
    avisos.push("Parte dos rascunhos das notas rápidas estava estragada e ficou de fora.");
  }
  return notas.filter((n) => !notaVazia(n));
}

async function conhecerFotos(arquivo: ArquivoAjustes) {
  const emUso = new Set<string>();
  const conhecer = async (src: string) => {
    emUso.add(src);
    if (!src.startsWith("data:") || arquivo.caminhos.has(src)) return src;
    const lida = await lerDados(src);
    if (!lida) return src;
    arquivo.caminhos.set(src, lida.caminho);
    if (emUso.has(lida.caminho) && !(await lerCopia(lida.caminho))) await guardarCopia(lida.caminho, lida.foto);
    return src;
  };
  await trocarFotos(blocosDaqui(), ler<Verso>(VERSO_CHAVE, VERSO_PADRAO), conhecer);
  await trocarFotos(arquivo.blocos ?? [], arquivo.verso ?? VERSO_PADRAO, conhecer);
}

export async function guardarFotosDoArquivo(arquivo: ArquivoAjustes): Promise<ArquivoAjustes> {
  const { blocos, verso } = await trocarFotos(arquivo.blocos ?? [], arquivo.verso ?? VERSO_PADRAO, guardarFoto);
  return { ...arquivo, blocos: arquivo.blocos && blocos, verso: arquivo.verso && verso };
}

export async function lerArquivoAjustes(conteudo: string): Promise<ArquivoAjustes> {
  let d: unknown;
  try {
    d = JSON.parse(conteudo.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Esse arquivo não é de ajustes do Organizalis.");
  }
  if (ehObjeto(d) && d.organizalis === "tema") {
    throw new Error("Esse arquivo é de um tema. Em Aparência, use Importar tema.");
  }
  if (!ehObjeto(d) || d.organizalis !== "ajustes") {
    throw new Error("Esse arquivo não é de ajustes do Organizalis.");
  }
  if (typeof d.versao !== "number" || d.versao > VERSAO) {
    throw new Error("Esse arquivo é de uma versão mais nova do Organizalis. Atualize o app antes de importar.");
  }

  const avisos: string[] = [];
  const data = typeof d.exportado_em === "string" ? new Date(d.exportado_em) : null;
  const arquivo: ArquivoAjustes = { exportadoEm: data && !Number.isNaN(data.getTime()) ? data : null, caminhos: new Map(), avisos };
  if (d.preferencias !== undefined) arquivo.preferencias = lerPreferencias(d.preferencias, avisos);
  if (d.temas !== undefined) arquivo.temas = lerListaTemas(d.temas, avisos);
  if (d.blocos !== undefined) arquivo.blocos = lerBlocos(d.blocos, avisos);
  if (d.verso !== undefined) arquivo.verso = lerVerso(d.verso, avisos);
  if (d.verso_disposicao === "vertical" || d.verso_disposicao === "horizontal") {
    arquivo.versoDisposicao = d.verso_disposicao;
  } else if (d.verso_disposicao !== undefined) {
    avisos.push("A disposição do verso não pôde ser lida. A daqui continua.");
  }
  if (d.agenda !== undefined) arquivo.agenda = lerPreferenciasAgenda(d.agenda, avisos);
  if (d.financas_modo === "basico" || d.financas_modo === "avancado") {
    arquivo.financasModo = d.financas_modo;
  } else if (d.financas_modo !== undefined) {
    avisos.push("O modo das Finanças não pôde ser lido. O daqui continua.");
  }
  if (d.rascunhos !== undefined) arquivo.rascunhos = lerRascunhos(d.rascunhos, avisos);
  await conhecerFotos(arquivo);
  return arquivo;
}

function emTexto(valor: unknown): string {
  return JSON.stringify(valor, (_, v: unknown) =>
    ehObjeto(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
}

function iguais(a: unknown, b: unknown): boolean {
  return emTexto(a) === emTexto(b);
}

function paraComparar(blocos: CaixaLayout[], caminhos: Map<string, string>) {
  return blocos.map(({ imagem, ...bloco }) => ({
    ...bloco,
    id: undefined,
    imagem: imagem && { ...imagem, src: caminhos.get(imagem.src) ?? imagem.src },
  }));
}

export function compararAjustes(arquivo: ArquivoAjustes): Comparacao {
  const mudancas: Mudanca[] = [];
  const avisos = [...arquivo.avisos];
  const valores: Record<string, unknown> = {};

  const temasDaqui = lerTemas();
  let temas = temasDaqui;
  if (arquivo.temas) {
    const vindos = arquivo.temas.filter((t) => !temasDaqui.some((d) => d.id === t.id && iguais(d, t)));
    const trocados = temasDaqui.map((d) => vindos.find((t) => t.id === d.id) ?? d);
    const novos = vindos.filter((t) => !temasDaqui.some((d) => d.id === t.id));
    const cabem = novos.slice(0, Math.max(0, LIMITE_TEMAS - trocados.length));
    if (cabem.length < novos.length) {
      avisos.push(`Cabem até ${LIMITE_TEMAS} temas. De fora: ${novos.slice(cabem.length).map((t) => t.nome).join(", ")}.`);
    }
    const mudaram = vindos.filter((t) => !novos.includes(t) || cabem.includes(t));
    if (mudaram.length) {
      temas = [...trocados, ...cabem];
      valores[TEMAS_CHAVE] = temas;
      mudancas.push({ rotulo: ROTULOS[TEMAS_CHAVE], detalhe: `${mudaram.length === 1 ? "Entra" : "Entram"}: ${mudaram.map((t) => t.nome).join(", ")}` });
    }
  }

  if (arquivo.preferencias) {
    const daqui = lerPrefs();
    const novas: Prefs = { ...daqui, ...arquivo.preferencias };
    if (novas.temaId && ![...TEMAS_EMBUTIDOS, ...temas].some((t) => t.id === novas.temaId)) {
      novas.temaId = daqui.temaId;
      avisos.push("O tema em uso no arquivo não veio junto. O tema de cores daqui continua.");
    }
    const campos = CAMPOS_PREFS.filter((c) => !iguais(daqui[c.chave], novas[c.chave]));
    if (campos.length) {
      valores[PREFS_CHAVE] = novas;
      mudancas.unshift({ rotulo: ROTULOS[PREFS_CHAVE], detalhe: juntar(campos.map((c) => c.nome)) });
    }
  }

  if (arquivo.blocos) {
    const daqui = blocosDaqui();
    if (!iguais(paraComparar(daqui, arquivo.caminhos), paraComparar(arquivo.blocos, arquivo.caminhos))) {
      const visiveis = arquivo.blocos.filter(caixaDisponivel).length;
      const visiveisAqui = daqui.filter(caixaDisponivel).length;
      const ocultos = arquivo.blocos.length - visiveis;
      valores[LAYOUT_CHAVE] = arquivo.blocos;
      mudancas.push({
        rotulo: ROTULOS[LAYOUT_CHAVE],
        detalhe:
          plural(visiveis, "bloco", "blocos") +
          (visiveisAqui ? ` no lugar ${visiveisAqui === 1 ? "do" : "dos"} ${visiveisAqui} de agora` : "") +
          (ocultos ? `, mais ${plural(ocultos, "escondido", "escondidos")} de Estudos` : ""),
      });
    }
  }

  if (arquivo.verso) {
    const daqui = ler<Verso>(VERSO_CHAVE, VERSO_PADRAO);
    const foto = ({ imagem }: Verso) => imagem && (arquivo.caminhos.get(imagem) ?? imagem);
    const partes = [
      arquivo.verso.texto !== daqui.texto && "frase",
      arquivo.verso.referencia !== daqui.referencia && "referência",
      foto(arquivo.verso) !== foto(daqui) && "foto",
    ].filter((p) => p !== false);
    if (partes.length) {
      valores[VERSO_CHAVE] = arquivo.verso;
      mudancas.push({ rotulo: ROTULOS[VERSO_CHAVE], detalhe: juntar(partes) });
    }
  }

  const disposicao = arquivo.versoDisposicao;
  if (disposicao && disposicao !== ler<OrientacaoVerso>(ORIENTACAO_VERSO_CHAVE, "vertical")) {
    valores[ORIENTACAO_VERSO_CHAVE] = disposicao;
    mudancas.push({ rotulo: ROTULOS[ORIENTACAO_VERSO_CHAVE], detalhe: DISPOSICOES[disposicao] });
  }

  if (arquivo.agenda) {
    const daqui = prefsAgendaDaqui();
    const novas: PrefsAgenda = { ...daqui, ...arquivo.agenda };
    const partes = [
      novas.visao !== daqui.visao && `abre em ${VISOES_AGENDA.find((v) => v.id === novas.visao)?.rotulo}`,
      novas.comecoSemana !== daqui.comecoSemana &&
        `semana começa em ${COMECOS_SEMANA.find((c) => c.id === novas.comecoSemana)?.rotulo.toLowerCase()}`,
    ].filter((p) => p !== false);
    if (partes.length) {
      valores[PREFS_AGENDA_CHAVE] = novas;
      mudancas.push({ rotulo: ROTULOS[PREFS_AGENDA_CHAVE], detalhe: juntar(partes) });
    }
  }

  const modo = arquivo.financasModo;
  if (modo && modo !== ler<ModoFinancas>(MODO_FINANCAS_CHAVE, "basico")) {
    valores[MODO_FINANCAS_CHAVE] = modo;
    mudancas.push({ rotulo: ROTULOS[MODO_FINANCAS_CHAVE], detalhe: MODOS_FINANCAS[modo] });
  }

  const notasDaqui = ler<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO).notas;
  const usados = new Set(notasDaqui.map((n) => n.id));
  const rascunhos: NotaRapida[] = [];
  for (const nota of arquivo.rascunhos ?? []) {
    if (notasDaqui.some((n) => n.html === nota.html)) continue;
    const id = usados.has(nota.id) ? crypto.randomUUID() : nota.id;
    usados.add(id);
    rascunhos.push({ ...nota, id });
  }
  if (rascunhos.length) {
    mudancas.push({
      rotulo: ROTULOS[CHAVE_NOTAS],
      detalhe: `${plural(rascunhos.length, "nota entra", "notas entram")}. As daqui continuam.`,
    });
  }

  return { mudancas, avisos, valores, rascunhos };
}

export function aplicarAjustes(arquivo: ArquivoAjustes): () => string[] {
  const { valores, rascunhos } = compararAjustes(arquivo);
  const temasAntes = lerTemas();
  if (rascunhos.length) {
    const estado = ler<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
    valores[CHAVE_NOTAS] = { ...estado, notas: [...estado.notas, ...rascunhos] };
  }
  const novos: TextoSalvo[] = Object.entries(valores).map(([chave, valor]) => ({ chave, texto: JSON.stringify(valor) }));
  const antigos = lerTextos(novos.map((n) => n.chave));
  gravarTextos(novos);

  return () => {
    const agora = lerTextos(novos.map((n) => n.chave));
    const intacta = (chave: string) =>
      agora.find((a) => a.chave === chave)?.texto === novos.find((n) => n.chave === chave)?.texto;
    const temaEmUso = valores[PREFS_CHAVE] && intacta(PREFS_CHAVE) ? null : lerPrefs().temaId;
    const usaTemaQueSairia =
      !!arquivo.temas?.some((t) => t.id === temaEmUso) && !temasAntes.some((t) => t.id === temaEmUso);
    const podeVoltar = (chave: string) => intacta(chave) && !(chave === TEMAS_CHAVE && usaTemaQueSairia);

    const deAjustes = antigos.filter((a) => a.chave !== CHAVE_NOTAS);
    const voltam = deAjustes.filter((a) => podeVoltar(a.chave));
    if (rascunhos.length) {
      const estado = ler<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
      const notas = estado.notas.filter((n) => !rascunhos.some((r) => r.id === n.id && r.html === n.html));
      const ativa = notas.some((n) => n.id === estado.ativa) ? estado.ativa : (notas[0]?.id ?? null);
      voltam.push({ chave: CHAVE_NOTAS, texto: JSON.stringify({ ...estado, notas, ativa }) });
    }
    gravarTextos(voltam);
    return deAjustes.filter((a) => !voltam.includes(a)).map((a) => ROTULOS[a.chave]);
  };
}
