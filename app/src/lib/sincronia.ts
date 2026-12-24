import { useSyncExternalStore } from "react";
import type { Mudanca } from "./ajustes";
import { api, ApiError } from "./api";
import {
  AJUSTES_DO_BANCO,
  EVENTO_PENDENCIA,
  esquecerHoras,
  gravarPendente,
  guardarNoAparelho,
  lerTextos,
  pendenteDesde,
  receberDoBanco,
} from "./armazenamento";
import { noAparelho } from "./conta";
import { MODO_FINANCAS_CHAVE } from "./financas";
import { isoDia } from "./format";
import { CAIXAS_PADRAO, LAYOUT_CHAVE } from "./layout";
import { lerTemas, PREFS_CHAVE, PREFS_PADRAO } from "./prefs";
import { PREFS_AGENDA_CHAVE, PREFS_AGENDA_PADRAO } from "./prefsAgenda";
import { baixarArquivo, LIMITE_TEMAS, TEMAS_CHAVE, TEMAS_PADRAO, type TemaPersonalizado } from "./temas";
import { ORIENTACAO_VERSO_CHAVE, VERSO_CHAVE, VERSO_PADRAO } from "./verso";

interface Ajuste {
  chave: string;
  valor: string;
  mudado_em: number;
}

/** Primeira vez deste aparelho, com ajustes diferentes dos guardados. */
export interface Duvida {
  mudancas: Mudanca[];
  avisos: string[];
}

const TRAVA = "organizalis-ajustes";
// "1", ou as chaves que ainda não puderam se acertar com o banco pela primeira vez.
const LIGADO = "organizalis-ajustes-ligado";
const FOTO_POR_ENVIAR = '"data:image/';

const PADROES: Record<string, unknown> = {
  [PREFS_CHAVE]: PREFS_PADRAO,
  [TEMAS_CHAVE]: TEMAS_PADRAO,
  [LAYOUT_CHAVE]: CAIXAS_PADRAO,
  [VERSO_CHAVE]: VERSO_PADRAO,
  [ORIENTACAO_VERSO_CHAVE]: "vertical",
  [MODO_FINANCAS_CHAVE]: "basico",
  [PREFS_AGENDA_CHAVE]: PREFS_AGENDA_PADRAO,
};

const NO_ARQUIVO: Record<string, string> = {
  [PREFS_CHAVE]: "preferencias",
  [TEMAS_CHAVE]: "temas",
  [LAYOUT_CHAVE]: "blocos",
  [VERSO_CHAVE]: "verso",
  [ORIENTACAO_VERSO_CHAVE]: "verso_disposicao",
  [MODO_FINANCAS_CHAVE]: "financas_modo",
  [PREFS_AGENDA_CHAVE]: "agenda",
};

let duvida: Duvida | null = null;
const ouvintes = new Set<() => void>();
let andamento: Promise<boolean> | null = null;

function definirDuvida(nova: Duvida | null) {
  duvida = nova;
  ouvintes.forEach((avisar) => avisar());
}

// Outra aba já respondeu à pergunta.
window.addEventListener("storage", (e) => {
  if (e.key === noAparelho(LIGADO) && e.newValue !== null && duvida) definirDuvida(null);
});

export function useDuvida(): Duvida | null {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => duvida,
  );
}

function textoDaqui(chave: string): string | null {
  return lerTextos([chave])[0].texto;
}

export function ajustesPorEnviar(): number {
  return AJUSTES_DO_BANCO.filter((chave) => pendenteDesde(chave) > 0).length;
}

export function useAjustesPorEnviar(): number {
  return useSyncExternalStore((avisar) => {
    window.addEventListener(EVENTO_PENDENCIA, avisar);
    window.addEventListener("storage", avisar);
    return () => {
      window.removeEventListener(EVENTO_PENDENCIA, avisar);
      window.removeEventListener("storage", avisar);
    };
  }, ajustesPorEnviar);
}

/** Se este aparelho já se acertou com o banco alguma vez. */
export function jaSincronizou(): boolean {
  return textoDaqui(LIGADO) !== null;
}

function porLigar(): string[] {
  const ligado = textoDaqui(LIGADO);
  return ligado === null ? AJUSTES_DO_BANCO : AJUSTES_DO_BANCO.filter((chave) => ligado.split(",").includes(chave));
}

function marcarLigado(faltam: string[]) {
  guardarNoAparelho(LIGADO, faltam.join(",") || "1");
}

/** Este aparelho passou a usar outro banco: os ajustes voltam a se acertar do zero. */
export function esquecerAjustes() {
  guardarNoAparelho(LIGADO, null);
  esquecerHoras();
}

/** Segura os ajustes enquanto `fazer` roda. */
export function semAcertar<T>(fazer: () => Promise<T>): Promise<T> {
  return navigator.locks.request(noAparelho(TRAVA), fazer);
}

/** Devolve false se o ajuste ainda não pode ir. */
async function enviar(chave: string, texto: string, hora: number, pendente: number): Promise<boolean> {
  // A foto vai primeiro para a tabela dela; depois disso o ajuste muda e vem para cá de novo.
  if (texto.includes(FOTO_POR_ENVIAR)) return false;
  const ficou = await api<Ajuste>(`/api/ajustes/${chave}`, {
    method: "PUT",
    body: { valor: texto, mudado_em: hora },
  });
  if (pendenteDesde(chave) === pendente) receberDoBanco(chave, ficou.valor, ficou.mudado_em);
  return true;
}

async function acertar(chave: string, doBanco: Ajuste | undefined): Promise<boolean> {
  const pendente = pendenteDesde(chave);
  const texto = textoDaqui(chave);
  if (doBanco && doBanco.mudado_em >= pendente) receberDoBanco(chave, doBanco.valor, doBanco.mudado_em);
  else if (pendente) return enviar(chave, texto ?? JSON.stringify(PADROES[chave]), pendente, pendente);
  else if (texto !== null) return enviar(chave, texto, Date.now(), 0);
  return true;
}

async function acertarTodos(doBanco: Map<string, Ajuste>) {
  let deuCerto = true;
  const pulados: string[] = [];
  for (const chave of AJUSTES_DO_BANCO) {
    try {
      if (!(await acertar(chave, doBanco.get(chave)))) pulados.push(chave);
    } catch (e) {
      if (e instanceof ApiError && (e.status === undefined || e.status === 401)) throw e;
      deuCerto = false;
    }
  }
  return { deuCerto, pulados };
}

function comoArquivo(ajustes: Ajuste[]): Record<string, unknown> {
  const campos = ajustes.flatMap(({ chave, valor }) =>
    NO_ARQUIVO[chave] ? [[NO_ARQUIVO[chave], JSON.parse(valor) as unknown]] : [],
  );
  return { organizalis: "ajustes", versao: 1, ...Object.fromEntries(campos) };
}

function temasDoBanco(ajustes: Ajuste[]): TemaPersonalizado[] {
  const temas: unknown = JSON.parse(ajustes.find(({ chave }) => chave === TEMAS_CHAVE)?.valor ?? "[]");
  return Array.isArray(temas) ? (temas as TemaPersonalizado[]) : [];
}

function somarTemas(primeiro: TemaPersonalizado[], depois: TemaPersonalizado[]) {
  const novos = depois.filter((tema) => !primeiro.some((outro) => outro.id === tema.id));
  const cabem = Math.max(0, LIMITE_TEMAS - primeiro.length);
  return { temas: [...primeiro, ...novos.slice(0, cabem)], entraram: Math.min(novos.length, cabem), fora: novos.slice(cabem) };
}

/** Na primeira vez, os temas importados aqui se juntam aos do banco em vez de sumir. */
function juntarTemas(ajustes: Ajuste[], daqui: TemaPersonalizado[]) {
  const doBanco = ajustes.find(({ chave }) => chave === TEMAS_CHAVE);
  const { temas, entraram } = somarTemas(temasDoBanco(ajustes), daqui);
  if (doBanco && entraram > 0) gravarPendente(TEMAS_CHAVE, JSON.stringify(temas), doBanco.mudado_em);
}

async function procurarDuvida(ajustes: Ajuste[]): Promise<Duvida | null> {
  const faltam = porLigar();
  const nosDois = ajustes.filter(({ chave }) => faltam.includes(chave) && textoDaqui(chave) !== null);
  if (nosDois.length === 0) return null;
  const { compararAjustes, lerArquivoAjustes } = await import("./ajustes");
  const arquivo = await lerArquivoAjustes(JSON.stringify(comoArquivo(nosDois)));
  const { mudancas, avisos } = compararAjustes(arquivo);
  const { fora } = somarTemas(temasDoBanco(nosDois), lerTemas());
  if (fora.length) {
    const nomes = fora.map((tema) => tema.nome).join(", ");
    mudancas.push({ rotulo: "Limite de temas", detalhe: `Cabem até ${LIMITE_TEMAS} temas. Saem daqui: ${nomes}` });
  }
  return mudancas.length > 0 ? { mudancas, avisos } : null;
}

async function rodada(): Promise<boolean> {
  try {
    const ajustes = await api<Ajuste[]>("/api/ajustes");
    const faltavam = porLigar();
    if (faltavam.length) {
      const nova = await procurarDuvida(ajustes);
      if (nova) {
        definirDuvida(nova);
        return true;
      }
      if (faltavam.includes(TEMAS_CHAVE)) juntarTemas(ajustes, lerTemas());
    }
    const { deuCerto, pulados } = await acertarTodos(new Map(ajustes.map((a) => [a.chave, a])));
    marcarLigado(faltavam.filter((chave) => pulados.includes(chave)));
    return deuCerto;
  } catch {
    return false;
  }
}

/** Uma aba por vez. Devolve se tudo o que havia foi acertado. */
export function sincronizar(): Promise<boolean> {
  if (duvida) return Promise.resolve(true);
  andamento ??= navigator.locks
    .request(noAparelho(TRAVA), rodada)
    .finally(() => {
      andamento = null;
    });
  return andamento;
}

function baixarCopia(texto: string, deOnde: string) {
  baixarArquivo(`organizalis-ajustes-${deOnde}-${isoDia(new Date())}.json`, texto);
}

/**
 * Antes de trocar, baixa uma cópia do lado que vai sumir. Os ajustes do banco são lidos de novo, porque
 * a pergunta pode ter ficado aberta. Devolve quantas fotos não entraram na cópia.
 */
async function trocarPor(usar: "guardados" | "daqui"): Promise<number> {
  // Outra aba respondeu primeiro.
  const faltam = porLigar();
  if (faltam.length === 0) return 0;
  const ajustes = (await api<Ajuste[]>("/api/ajustes")).filter(({ chave }) => faltam.includes(chave));
  const { copiarComFotos, montarArquivoAjustes } = await import("./ajustes");
  const temasDaqui = lerTemas();
  const copia = await (usar === "guardados" ? montarArquivoAjustes(false) : copiarComFotos(comoArquivo(ajustes)));
  baixarCopia(copia.texto, usar === "guardados" ? "deste-aparelho" : "guardados");
  if (usar === "guardados") {
    for (const { chave, valor, mudado_em } of ajustes) receberDoBanco(chave, valor, mudado_em);
    if (faltam.includes(TEMAS_CHAVE)) juntarTemas(ajustes, temasDaqui);
  } else {
    for (const { chave, mudado_em } of ajustes) {
      const texto =
        chave === TEMAS_CHAVE
          ? JSON.stringify(somarTemas(temasDaqui, temasDoBanco(ajustes)).temas)
          : textoDaqui(chave);
      if (texto !== null) gravarPendente(chave, texto, mudado_em);
    }
  }
  marcarLigado([]);
  return copia.semFoto;
}

export async function resolverDuvida(usar: "guardados" | "daqui"): Promise<number> {
  const semFoto = await navigator.locks.request(noAparelho(TRAVA), () => trocarPor(usar));
  definirDuvida(null);
  await sincronizar();
  return semFoto;
}
