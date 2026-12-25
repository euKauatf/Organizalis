import { cabecalhoDoApp, COM_CONTA, contaAberta, marcarSessaoEncerrada, NO_SITE } from "./conta";
import { marcarAppAntigo } from "./versao";

export const INSTALADO = window.location.hostname === "tauri.localhost";

export const API_URL: string =
  import.meta.env.VITE_API_URL ?? (NO_SITE ? "" : "http://localhost:8000");

// Só Estudos continua na API Python. O resto já roda na API em Rust, nesta URL. No site do servidor,
// a API fica no mesmo endereço das páginas.
export const API_AGENDA_URL: string =
  import.meta.env.VITE_API_AGENDA_URL ??
  (NO_SITE ? "" : INSTALADO ? "http://127.0.0.1:8011" : "http://localhost:8001");

const ROTAS_RUST = ["/api/agenda", "/api/financas", "/api/habitos", "/api/backup", "/api/imagens-home", "/api/anotacoes", "/api/arquivos", "/api/ajustes", "/api/conta", "/api/convites"];

function vaiParaORust(caminho: string): boolean {
  return ROTAS_RUST.some((r) => caminho.startsWith(r));
}

// Podem levar uma senha, que não deve ficar na memória para repetir.
function ehDaConta(caminho: string): boolean {
  return caminho.startsWith("/api/conta") || caminho.startsWith("/api/convites");
}

export function urlDaRota(caminho: string): string {
  return (vaiParaORust(caminho) ? API_AGENDA_URL : API_URL) + caminho;
}

const LIMITE_AO_SAIR = 60_000;
const APP_ANTIGO = 426;
const SEM_SESSAO = 401;
// Aqui o 401 quer dizer senha errada, não sessão encerrada.
const SEM_LOGIN = ["/api/conta/entrar", "/api/conta/convite", "/api/conta/redefinir"];
const SEM_CONEXAO = COM_CONTA
  ? "Não consegui falar com o Organizalis. Confira a internet e tente de novo."
  : "Não consegui conectar ao servidor. Confira se ele está ligado e tente de novo.";

type Metodo = "GET" | "POST" | "PUT" | "DELETE";

export class ApiError extends Error {
  status?: number;

  constructor(mensagem: string, status?: number) {
    super(mensagem);
    this.status = status;
  }
}

interface Opcoes {
  method?: Metodo;
  body?: unknown;
  aoSair?: boolean;
  /** Fora dos POST: o pedido soma algo, então repeti-lo não pode valer duas vezes. */
  umaVez?: boolean;
  /** Chave do envio, quando o mesmo pedido pode voltar depois de a página fechar. Até 36 letras. */
  chave?: string;
}

const gravando = new Set<Promise<unknown>>();
let gravacoes = 0;

export function api<T = unknown>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { method = "GET", umaVez = method === "POST" } = opcoes;
  if (method === "GET") return pedir<T>(caminho, opcoes);
  gravacoes++;
  const pedido =
    umaVez && vaiParaORust(caminho) && !SEM_CHAVE.includes(caminho) && !ehDaConta(caminho)
      ? criarUmaVez<T>(caminho, opcoes)
      : pedir<T>(caminho, opcoes);
  const terminou: Promise<unknown> = pedido.then(
    () => gravando.delete(terminou),
    () => gravando.delete(terminou),
  );
  gravando.add(terminou);
  return pedido;
}

/** Lê de novo sem misturar com uma gravação em andamento. Devolve null se não houve brecha. */
export async function relerEntreGravacoes<T>(ler: () => Promise<T>): Promise<{ dados: T } | null> {
  for (let vez = 0; vez < 3; vez++) {
    while (gravando.size > 0) await Promise.all(gravando);
    const antes = gravacoes;
    const dados = await ler();
    if (antes === gravacoes) return { dados };
  }
  return null;
}

// Já reconhecem o conteúdo repetido, ou podem mesmo rodar de novo.
const SEM_CHAVE = ["/api/backup", "/api/imagens-home", "/api/imagens-home/faltam", "/api/anotacoes/imagens"];
const FALHA_RAPIDA_MS = 5_000;
const ESPERA_PARA_REPETIR_MS = 1_000;
const LEMBRAR_ENVIO_MS = 10 * 60_000;

const enviosEmDuvida = new Map<string, { chave: string; falhouEm: number }>();

function semResposta(e: unknown): boolean {
  return e instanceof ApiError && (e.status === undefined || e.status >= 500);
}

/**
 * Quando a conexão cai, não dá para saber se o item foi criado. O envio leva uma chave: repetido com
 * a mesma chave, o servidor devolve o item de antes em vez de criar outro.
 */
async function criarUmaVez<T>(caminho: string, opcoes: Opcoes): Promise<T> {
  const pedido = `${caminho} ${JSON.stringify(opcoes.body)}`;
  const anterior = enviosEmDuvida.get(pedido);
  enviosEmDuvida.delete(pedido);
  const chave =
    opcoes.chave ??
    (anterior && Date.now() - anterior.falhouEm < LEMBRAR_ENVIO_MS ? anterior.chave : crypto.randomUUID());
  const inicio = Date.now();
  try {
    try {
      return await pedir<T>(caminho, opcoes, chave);
    } catch (e) {
      if (!semResposta(e) || Date.now() - inicio > FALHA_RAPIDA_MS) throw e;
      await new Promise((r) => setTimeout(r, ESPERA_PARA_REPETIR_MS));
      return await pedir<T>(caminho, opcoes, chave);
    }
  } catch (e) {
    if (semResposta(e)) enviosEmDuvida.set(pedido, { chave, falhouEm: Date.now() });
    throw e;
  }
}

async function pedir<T>(caminho: string, opcoes: Opcoes, chave?: string): Promise<T> {
  const { method = "GET", body, aoSair = false } = opcoes;
  const corpo = body !== undefined ? JSON.stringify(body) : undefined;
  let res: Response;
  try {
    res = await fetch(urlDaRota(caminho), {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(chave && { "X-Envio": chave }),
        ...(contaAberta && { "X-Conta": String(contaAberta.id) }),
        ...cabecalhoDoApp(),
      },
      body: corpo,
      keepalive: aoSair && new Blob([corpo ?? ""]).size < LIMITE_AO_SAIR,
    });
  } catch {
    throw new ApiError(SEM_CONEXAO);
  }

  // A API sempre responde em JSON. Outra coisa é a página de espera da hospedagem, enquanto o
  // servidor acorda, ou o app sem resposta dele: o pedido não chegou.
  if ((res.ok || res.status >= 500) && !res.headers.get("content-type")?.includes("json")) throw new ApiError(SEM_CONEXAO);
  const dados: unknown = await res.json().catch(() => null);

  // O servidor confere a conta em todo pedido: se respondeu, a sessão voltou, talvez por outra aba.
  if (res.ok && contaAberta) marcarSessaoEncerrada(false);

  if (!res.ok) {
    if (res.status === APP_ANTIGO) marcarAppAntigo();
    if (res.status === SEM_SESSAO && contaAberta && !SEM_LOGIN.some((r) => caminho.startsWith(r))) {
      marcarSessaoEncerrada(true);
    }
    const d = dados as { detail?: unknown; erro?: string } | null;
    const msg =
      (typeof d?.detail === "string" && d.detail) || d?.erro || `A API respondeu com erro ${res.status}.`;
    throw new ApiError(msg, res.status);
  }

  if (dados && typeof dados === "object" && !Array.isArray(dados) && "erro" in dados) {
    throw new ApiError(String((dados as { erro: unknown }).erro));
  }
  return dados as T;
}

export function mensagemDeErro(e: unknown): string {
  return e instanceof Error ? e.message : "Algo deu errado.";
}
