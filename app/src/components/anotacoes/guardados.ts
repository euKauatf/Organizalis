import { api, ApiError } from "../../lib/api";
import { guardarNoAparelho, lerDoAparelho } from "../../lib/armazenamento";
import { noAparelho } from "../../lib/conta";
import type { ItemAnotacao } from "../../lib/types";
import { CORES_ANOTACAO } from "./aparencia";

/** `guardar_antes` pede que o texto atual vá para o histórico antes de este entrar. */
export type CamposDaNota = Partial<ItemAnotacao> & { guardar_antes?: boolean };

/** Texto de nota que ainda não teve resposta do servidor. */
export interface TextoGuardado {
  id: number;
  versao?: number;
  gravador: string;
  vez: number;
  campos: CamposDaNota;
  /** Quando só o título ficou guardado: ele só vale se a nota ainda tiver um destes. */
  titulosDaqui?: string[];
  /** A nota era de outro banco: o texto vira uma nota nova. */
  semNota?: boolean;
}

export interface RespostaDaNota {
  id: number;
  versao: number;
  copia: boolean;
  titulo?: string;
  na_lixeira?: boolean;
  /** Este texto já tinha chegado, e outro editor escreveu depois. */
  mudou_depois?: boolean;
}

export interface Envio {
  mandou: number;
  copias: number[];
  recuperadas: number[];
}

const CHAVE = "organizalis-texto:";
export const EVENTO_GUARDADO = "organizalis:texto-guardado";
const TRAVA = "organizalis-textos";
const NAO_EXISTE = 404;
const SEM_SESSAO = 401;
const SEM_ESPACO = 507;
const abertas = new Set<string>();
const travas = new Map<string, () => void>();

/** Devolve false se o aparelho não tiver espaço. */
export function guardarTexto(texto: TextoGuardado): boolean {
  return guardarNoAparelho(CHAVE + texto.gravador, JSON.stringify(texto));
}

export function textosGuardados(): TextoGuardado[] {
  return lerDoAparelho(CHAVE).flatMap(({ texto }) => {
    try {
      return [JSON.parse(texto ?? "") as TextoGuardado];
    } catch {
      return [];
    }
  });
}

/** Esquece o texto, a não ser que já haja um mais novo do mesmo editor. */
export function soltarTexto(gravador: string, vez: number) {
  const atual = textosGuardados().find((t) => t.gravador === gravador);
  if (atual && atual.vez <= vez) guardarNoAparelho(CHAVE + gravador, null);
}

/** Os textos que sobraram são de notas do banco anterior, que podem ter outro dono neste. */
export function soltarDasNotas() {
  textosGuardados().forEach((texto) => guardarTexto({ ...texto, semNota: true }));
}

const nomeDaTrava = (gravador: string) => noAparelho(CHAVE + gravador);

/** Enquanto o editor estiver aberto, é ele quem insiste. A trava avisa as outras abas. */
export function ocupar(gravador: string) {
  if (abertas.has(gravador)) return;
  abertas.add(gravador);
  navigator.locks
    .request(nomeDaTrava(gravador), () => new Promise<void>((soltar) => {
      if (abertas.has(gravador)) travas.set(gravador, soltar);
      else soltar();
    }))
    .catch(() => {});
}

export function desocupar(gravador: string) {
  abertas.delete(gravador);
  travas.get(gravador)?.();
  travas.delete(gravador);
  if (textosGuardados().some((t) => t.gravador === gravador)) window.dispatchEvent(new Event(EVENTO_GUARDADO));
}

async function ocupadas(): Promise<Set<string | undefined>> {
  const { held = [] } = await navigator.locks.query();
  return new Set(held.map((trava) => trava.name));
}

async function mandarTitulo({ id, campos, titulosDaqui = [], semNota }: TextoGuardado) {
  if (semNota) return;
  try {
    const { titulo } = await api<ItemAnotacao>(`/api/anotacoes/${id}`);
    if (titulosDaqui.includes(titulo)) await api(`/api/anotacoes/${id}`, { method: "PUT", body: campos });
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== NAO_EXISTE) throw e;
  }
}

async function mandar(texto: TextoGuardado, envio: Envio) {
  const { id, campos, versao, gravador, vez, semNota } = texto;
  if (campos.conteudo === undefined) return mandarTitulo(texto);
  try {
    if (semNota) throw new ApiError("Nota de outro banco.", NAO_EXISTE);
    const resposta = await api<RespostaDaNota>(`/api/anotacoes/${id}`, {
      method: "PUT",
      body: { ...campos, versao, gravador, vez },
    });
    if (resposta.copia) envio.copias.push(resposta.id);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== NAO_EXISTE) throw e;
    const { id: nova } = await api<{ id: number }>("/api/anotacoes", {
      method: "POST",
      body: {
        titulo: "Texto recuperado",
        emoji: "📝",
        cor: CORES_ANOTACAO[0].hex,
        tipo: "arquivo",
        parent_id: null,
        conteudo: campos.conteudo,
      },
      chave: gravador.replaceAll("-", "") + vez.toString(36),
    });
    envio.recuperadas.push(nova);
  }
}

let parado = false;

/** Segura o envio dos textos enquanto `fazer` roda. O que já saiu termina antes. */
export async function semEnviar<T>(fazer: () => Promise<T>): Promise<T> {
  parado = true;
  try {
    return await navigator.locks.request(noAparelho(TRAVA), fazer);
  } finally {
    parado = false;
  }
}

async function mandarTodos(): Promise<Envio> {
  const envio: Envio = { mandou: 0, copias: [], recuperadas: [] };
  const deOutros = await ocupadas();
  for (const texto of textosGuardados()) {
    if (parado) break;
    if (abertas.has(texto.gravador) || deOutros.has(nomeDaTrava(texto.gravador))) continue;
    try {
      await mandar(texto, envio);
      soltarTexto(texto.gravador, texto.vez);
      envio.mandou += 1;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === undefined || [SEM_SESSAO, SEM_ESPACO].includes(e.status)) break;
    }
  }
  return envio;
}

let andamento: Promise<Envio> | null = null;

/** Manda o que ficou neste aparelho de uma página que já fechou. */
export function enviarGuardados(): Promise<Envio> {
  andamento ??= navigator.locks.request(noAparelho(TRAVA), mandarTodos).finally(() => {
    andamento = null;
  });
  return andamento;
}
