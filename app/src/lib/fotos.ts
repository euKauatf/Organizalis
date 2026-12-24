import { useEffect, useState } from "react";
import { api, urlDaRota } from "./api";
import { guardarNoAparelho, ler } from "./armazenamento";
import { cabecalhoDoApp, contaTrocou, noAparelho } from "./conta";

export const ROTA_FOTOS = "/api/imagens-home";
const CAMINHO = /^\/api\/imagens-home\/[0-9a-f]{64}\.(?:jpg|png|webp|gif)$/;
const EXTENSOES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const BANCO = noAparelho("organizalis-fotos");
const LOJA = "fotos";
const INTERVALO_MS = 10_000;
const POR_ENVIAR = "organizalis-fotos-por-enviar";
const SOLTAS = "organizalis-fotos-soltas";
const PRAZO_SOLTA_MS = 30 * 86_400_000;

type Falha = "sumiu" | "indisponivel";

interface FotoAberta {
  src: string;
  url: string | null;
  falha: Falha | null;
}

const enderecos = new Map<string, string>();
let banco: Promise<IDBDatabase> | null = null;

export function ehFotoGuardada(src: string): boolean {
  return CAMINHO.test(src);
}

export function ehFotoValida(src: unknown): src is string {
  return typeof src === "string" && (/^(data:image\/|https:\/\/)/.test(src) || ehFotoGuardada(src));
}

function abrirBanco(): Promise<IDBDatabase> {
  banco ??= new Promise<IDBDatabase>((resolve, reject) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
    pedido.onerror = () => reject(pedido.error);
    pedido.onsuccess = () => {
      pedido.result.onclose = () => {
        banco = null;
      };
      pedido.result.onversionchange = () => {
        pedido.result.close();
        banco = null;
      };
      resolve(pedido.result);
    };
  }).catch((e: unknown) => {
    banco = null;
    throw e;
  });
  return banco;
}

async function usarLoja<T>(modo: IDBTransactionMode, usar: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const aberto = await abrirBanco();
  return new Promise((resolve, reject) => {
    const transacao = aberto.transaction(LOJA, modo);
    const pedido = usar(transacao.objectStore(LOJA));
    transacao.oncomplete = () => resolve(pedido.result);
    transacao.onabort = () => reject(transacao.error);
  });
}

export async function lerCopia(caminho: string): Promise<Blob | null> {
  try {
    const copia = await usarLoja<unknown>("readonly", (loja) => loja.get(caminho));
    if (!(copia instanceof Blob)) return null;
    await copia.arrayBuffer();
    return copia;
  } catch {
    return null;
  }
}

export async function guardarCopia(caminho: string, foto: Blob): Promise<boolean> {
  if (contaTrocou()) return false;
  try {
    await usarLoja("readwrite", (loja) => loja.put(foto, caminho));
    return true;
  } catch {
    return false;
  }
}

/** Apaga as cópias que nenhum ajuste usa há 30 dias, o mesmo prazo do banco. */
export async function limparCopias(emUso: string[]): Promise<void> {
  if (contaTrocou()) return;
  try {
    const agora = Date.now();
    const antes = ler<Record<string, number>>(SOLTAS, {});
    const soltas: Record<string, number> = {};
    const vencidas: string[] = [];
    for (const chave of await usarLoja("readonly", (loja) => loja.getAllKeys())) {
      if (typeof chave !== "string" || emUso.includes(chave)) continue;
      const desde = antes[chave] ?? agora;
      if (agora - desde > PRAZO_SOLTA_MS) vencidas.push(chave);
      else soltas[chave] = desde;
    }
    for (const chave of vencidas) await usarLoja("readwrite", (loja) => loja.delete(chave));
    confirmarFotos(vencidas);
    if (JSON.stringify(soltas) !== JSON.stringify(antes)) guardarNoAparelho(SOLTAS, JSON.stringify(soltas));
  } catch {
    return;
  }
}

function comoTexto(foto: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("Não consegui ler essa foto."));
    leitor.readAsDataURL(foto);
  });
}

export async function lerDados(src: string): Promise<{ caminho: string; foto: Blob } | null> {
  try {
    const foto = await (await fetch(src)).blob();
    const extensao = EXTENSOES[foto.type];
    if (!extensao || foto.size === 0) return null;
    const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", await foto.arrayBuffer()));
    const nome = Array.from(resumo, (b) => b.toString(16).padStart(2, "0")).join("");
    return { caminho: `${ROTA_FOTOS}/${nome}.${extensao}`, foto };
  } catch {
    return null;
  }
}

export async function enviarFoto(foto: Blob): Promise<void> {
  await api(ROTA_FOTOS, { method: "POST", body: { dados: await comoTexto(foto) } });
}

/** Fotos escolhidas aqui que o servidor ainda não confirmou. */
export function fotosSemConfirmar(): string[] {
  return ler<string[]>(POR_ENVIAR, []);
}

export function confirmarFotos(caminhos: string[]) {
  const antes = fotosSemConfirmar();
  const faltam = antes.filter((caminho) => !caminhos.includes(caminho));
  if (faltam.length < antes.length) guardarNoAparelho(POR_ENVIAR, JSON.stringify(faltam));
}

export function lembrarFoto(caminho: string, foto: Blob): string {
  const url = enderecos.get(caminho) ?? URL.createObjectURL(foto);
  enderecos.set(caminho, url);
  return url;
}

export async function guardarFoto(src: string): Promise<string> {
  if (!src.startsWith("data:")) return src;
  const lida = await lerDados(src);
  if (!lida) return src;
  const { caminho, foto } = lida;
  if (!(await guardarCopia(caminho, foto))) return src;
  guardarNoAparelho(POR_ENVIAR, JSON.stringify([...new Set([...fotosSemConfirmar(), caminho])]));
  lembrarFoto(caminho, foto);
  return caminho;
}

async function buscarFoto(caminho: string): Promise<Blob | Falha> {
  const copia = await lerCopia(caminho);
  if (copia) return copia;
  try {
    const res = await fetch(urlDaRota(caminho), { headers: cabecalhoDoApp() });
    if (res.ok) {
      const foto = await res.blob();
      // Enquanto o servidor acorda, a hospedagem pode responder com uma página dela.
      if (!foto.type.startsWith("image/")) return "indisponivel";
      await guardarCopia(caminho, foto);
      return foto;
    }
    const corpo = (await res.json().catch(() => null)) as { detail?: unknown } | null;
    return res.status === 404 && corpo?.detail ? "sumiu" : "indisponivel";
  } catch {
    return "indisponivel";
  }
}

export async function fotoComoDados(caminho: string): Promise<string | null> {
  const foto = await buscarFoto(caminho);
  return foto instanceof Blob ? comoTexto(foto) : null;
}

async function abrirFoto(src: string): Promise<FotoAberta> {
  const pronta = enderecos.get(src);
  if (pronta) return { src, url: pronta, falha: null };
  const foto = await buscarFoto(src);
  return foto instanceof Blob ? { src, url: lembrarFoto(src, foto), falha: null } : { src, url: null, falha: foto };
}

export function useFoto(src: string | null): { url: string | null; falha: Falha | null } {
  const guardada = src !== null && ehFotoGuardada(src);
  const [aberta, setAberta] = useState<FotoAberta | null>(() => {
    const url = src === null ? undefined : enderecos.get(src);
    return src !== null && url ? { src, url, falha: null } : null;
  });
  const [tentativa, setTentativa] = useState(0);
  const atual = aberta?.src === src ? aberta : null;
  const falha = guardada ? (atual?.falha ?? null) : null;

  useEffect(() => {
    if (!guardada) return;
    let vale = true;
    abrirFoto(src).then((foto) => {
      if (vale) setAberta(foto);
    });
    return () => {
      vale = false;
    };
  }, [src, guardada, tentativa]);

  useEffect(() => {
    if (!falha) return;
    const tentar = () => {
      if (!document.hidden) setTentativa((n) => n + 1);
    };
    const relogio = falha === "indisponivel" ? setInterval(tentar, INTERVALO_MS) : undefined;
    window.addEventListener("focus", tentar);
    window.addEventListener("online", tentar);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("focus", tentar);
      window.removeEventListener("online", tentar);
    };
  }, [falha]);

  if (!guardada) return { url: src, falha: null };
  return { url: atual?.url ?? null, falha };
}
