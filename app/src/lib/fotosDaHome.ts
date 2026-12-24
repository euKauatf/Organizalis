import { useEffect } from "react";
import { api, ApiError } from "./api";
import { gravar, ler } from "./armazenamento";
import {
  confirmarFotos,
  ehFotoGuardada,
  enviarFoto,
  fotosSemConfirmar,
  guardarCopia,
  lembrarFoto,
  lerCopia,
  lerDados,
  limparCopias,
  ROTA_FOTOS,
} from "./fotos";
import { LAYOUT_CHAVE, normalizarLayout, type CaixaLayout } from "./layout";
import { VERSO_CHAVE, VERSO_PADRAO, type Verso } from "./verso";

const FOTO_RECUSADA = [400, 413, 422];
const ESPERA_MS = 30_000;

let fila: Promise<boolean> = Promise.resolve(true);

function blocosSalvos(): CaixaLayout[] {
  return normalizarLayout(ler<unknown>(LAYOUT_CHAVE, []));
}

function fotosEmUso(): string[] {
  const doVerso = ler<Verso>(VERSO_CHAVE, VERSO_PADRAO).imagem;
  const srcs = blocosSalvos().flatMap((c) => (c.imagem ? [c.imagem.src] : []));
  return [...new Set(doVerso ? [...srcs, doVerso] : srcs)];
}

/** Fotos da tela inicial e do verso que só existem neste aparelho. */
export function fotosPorEnviar(): number {
  const semConfirmar = fotosSemConfirmar();
  return fotosEmUso().filter((src) => src.startsWith("data:") || semConfirmar.includes(src)).length;
}

function trocarFoto(de: string, para: string) {
  const blocos = blocosSalvos();
  if (blocos.some((c) => c.imagem?.src === de)) {
    gravar(
      LAYOUT_CHAVE,
      blocos.map((c) => (c.imagem?.src === de ? { ...c, imagem: { ...c.imagem, src: para } } : c)),
    );
  }
  const verso = ler<Verso>(VERSO_CHAVE, VERSO_PADRAO);
  if (verso.imagem === de) gravar(VERSO_CHAVE, { ...verso, imagem: para });
}

async function enviarSeAceita(foto: Blob): Promise<boolean> {
  try {
    await enviarFoto(foto);
    return true;
  } catch (e) {
    if (e instanceof ApiError && e.status !== undefined && FOTO_RECUSADA.includes(e.status)) return false;
    throw e;
  }
}

async function levarAntiga(src: string) {
  const lida = await lerDados(src);
  if (!lida || !(await guardarCopia(lida.caminho, lida.foto)) || !(await enviarSeAceita(lida.foto))) return;
  lembrarFoto(lida.caminho, lida.foto);
  trocarFoto(src, lida.caminho);
}

async function reenviar(nome: string) {
  const caminho = `${ROTA_FOTOS}/${nome}`;
  const copia = await lerCopia(caminho);
  if (copia && (await enviarSeAceita(copia))) confirmarFotos([caminho]);
}

async function enviarCada(itens: string[], enviar: (item: string) => Promise<void>): Promise<boolean> {
  let deuCerto = true;
  for (const item of itens) {
    try {
      await enviar(item);
    } catch (e) {
      if (e instanceof ApiError && e.status === undefined) throw e;
      deuCerto = false;
    }
  }
  return deuCerto;
}

async function enviarPendentes(): Promise<boolean> {
  try {
    const fotos = fotosEmUso();
    const antigas = await enviarCada(
      fotos.filter((src) => src.startsWith("data:")),
      levarAntiga,
    );
    const nomes = fotos.filter(ehFotoGuardada).map((src) => src.slice(ROTA_FOTOS.length + 1));
    if (nomes.length === 0) return antigas;
    const faltam = await api<string[]>(`${ROTA_FOTOS}/faltam`, { method: "POST", body: { nomes } });
    confirmarFotos(nomes.filter((nome) => !faltam.includes(nome)).map((nome) => `${ROTA_FOTOS}/${nome}`));
    return (await enviarCada(faltam, reenviar)) && antigas;
  } catch {
    return false;
  }
}

export function enviarFotosDaHome(): Promise<boolean> {
  fila = fila.then(async () => {
    const deuCerto = await enviarPendentes();
    await limparCopias(fotosEmUso());
    return deuCerto;
  });
  return fila;
}

export function useEnviarFotos(srcs: string[]) {
  const emUso = srcs.map((src) => (ehFotoGuardada(src) ? src : src.length)).join(" ");
  useEffect(() => {
    let vale = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const enviar = async () => {
      clearTimeout(espera);
      const deuCerto = await enviarFotosDaHome();
      if (!vale || deuCerto) return;
      clearTimeout(espera);
      espera = setTimeout(enviar, ESPERA_MS);
    };
    enviar();
    window.addEventListener("focus", enviar);
    window.addEventListener("online", enviar);
    return () => {
      vale = false;
      clearTimeout(espera);
      window.removeEventListener("focus", enviar);
      window.removeEventListener("online", enviar);
    };
  }, [emUso]);
}
