import { api } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";
import {
  desocupar,
  enviarGuardados,
  guardarTexto,
  ocupar,
  soltarTexto,
  type CamposDaNota,
  type RespostaDaNota,
} from "./guardados";

export const NOTA_MUDOU = "anotacao-mudou";
export const entreJanelas = new BroadcastChannel("organizalis-anotacoes");

export function notaMudou() {
  window.dispatchEvent(new Event(NOTA_MUDOU));
  entreJanelas.postMessage(NOTA_MUDOU);
}

const ESPERA_DOS_GUARDADOS_MS = 4_000;

export interface Gravacao extends RespostaDaNota {
  separou: boolean;
}

export interface Caneta {
  gravar: (campos: CamposDaNota, aoSair?: boolean) => Promise<Gravacao | null>;
  /** Devolve false se outro título passou na frente deste. */
  gravarTitulo: (titulo: string, antes: string, aoSair?: boolean) => Promise<boolean>;
  acompanhar: (versao: number | undefined) => boolean;
  separada: () => boolean;
  vez: () => number;
  /** Se o último texto ficou guardado neste aparelho. */
  guardou: () => boolean;
  guardouTitulo: () => boolean;
  /** Espera o que ainda está sendo gravado. */
  terminar: () => Promise<unknown>;
  /** Marca o editor como aberto. Devolve o que chamar quando ele fechar. */
  segurar: () => () => void;
}

const emAndamento = new Set<Promise<unknown>>();
const naFila = new Set<() => void>();

/** Quem for ler as notas espera este pedido também. */
export function acompanharGravacao(pedido: Promise<unknown>) {
  emAndamento.add(pedido);
  void pedido.finally(() => emAndamento.delete(pedido));
}

window.addEventListener("pagehide", () => naFila.forEach((enviarJa) => enviarJa()));

let guardadosDeAntes: Promise<unknown> | null = null;

/** Espera também o que ficou guardado da última vez, para a página não abrir com o texto antigo. */
export async function esperarGravacoes(): Promise<void> {
  guardadosDeAntes ??= Promise.race([
    enviarGuardados(),
    new Promise((pronto) => setTimeout(pronto, ESPERA_DOS_GUARDADOS_MS)),
  ]).catch(() => {});
  await guardadosDeAntes;
  await Promise.allSettled(emAndamento);
}

export function criarCaneta(item: ItemAnotacao): Caneta {
  const gravador = crypto.randomUUID();
  let alvo = { id: item.id, versao: item.versao };
  let ultima = 0;
  let abertas = 0;
  let fila: Promise<unknown> = Promise.resolve();
  let naTela = false;
  let guardou = true;
  let semResposta: string | null = null;
  const gravadorDoTitulo = crypto.randomUUID();
  const titulosDaqui = new Set<string>();
  let vezDoTitulo = 0;
  let guardouTitulo = true;

  const liberar = () => {
    if (naTela || abertas > 0) return;
    desocupar(gravador);
    desocupar(gravadorDoTitulo);
  };

  const registrar = (pedido: Promise<unknown>) => {
    fila = Promise.allSettled([fila, pedido]);
    emAndamento.add(pedido);
    abertas += 1;
    const terminar = () => {
      abertas -= 1;
      emAndamento.delete(pedido);
      liberar();
    };
    pedido.then(terminar, terminar);
  };

  const enviar = async (campos: CamposDaNota, vez: number, aoSair: boolean) => {
    const temTexto = campos.conteudo !== undefined;
    if (temTexto && vez !== ultima) return null;
    const resposta = await api<RespostaDaNota>(`/api/anotacoes/${alvo.id}`, {
      method: "PUT",
      body: temTexto ? { ...campos, versao: alvo.versao, gravador, vez, saindo: aoSair } : campos,
      aoSair,
    });
    const separou = resposta.copia && alvo.id !== resposta.id;
    if (temTexto) {
      alvo = { id: resposta.id, versao: resposta.versao };
      soltarTexto(gravador, vez);
    }
    return { ...resposta, separou };
  };

  const enviarTitulo = async (titulo: string, vez: number, aoSair: boolean) => {
    if (vez !== vezDoTitulo) return false;
    await api(`/api/anotacoes/${alvo.id}`, { method: "PUT", body: { titulo }, aoSair });
    soltarTexto(gravadorDoTitulo, vez);
    return true;
  };

  const esperarNaFila = async <T>(mandar: (aoSair: boolean) => Promise<T>) => {
    const enviarJa = () => void mandar(true).catch(() => {});
    naFila.add(enviarJa);
    await fila;
    naFila.delete(enviarJa);
    return mandar(false);
  };

  return {
    gravar: (campos, aoSair = false) => {
      const texto = campos.conteudo === undefined ? null : JSON.stringify(campos);
      // Repetir o mesmo texto com a mesma vez deixa o servidor reconhecer que ele já chegou.
      if (texto !== null && texto !== semResposta) ultima += 1;
      const vez = ultima;
      if (texto !== null) {
        semResposta = texto;
        ocupar(gravador);
        guardou = guardarTexto({ ...alvo, gravador, vez, campos });
      }
      const mandar = (saindo: boolean) => enviar(campos, vez, saindo);
      const pedido = aoSair ? mandar(true) : esperarNaFila(mandar);
      pedido.then(
        () => {
          if (texto !== null && vez === ultima) semResposta = null;
        },
        () => {},
      );
      registrar(pedido);
      pedido.then(
        (gravacao) => {
          if (gravacao?.mudou_depois) notaMudou();
        },
        () => {},
      );
      return pedido;
    },
    gravarTitulo: (titulo, antes, aoSair = false) => {
      const vez = ++vezDoTitulo;
      titulosDaqui.add(antes);
      ocupar(gravadorDoTitulo);
      guardouTitulo = guardarTexto({
        id: alvo.id,
        gravador: gravadorDoTitulo,
        vez,
        campos: { titulo },
        titulosDaqui: [...titulosDaqui],
      });
      titulosDaqui.add(titulo);
      const mandar = (saindo: boolean) => enviarTitulo(titulo, vez, saindo);
      const pedido = aoSair ? mandar(true) : esperarNaFila(mandar);
      registrar(pedido);
      return pedido;
    },
    acompanhar: (versao) => {
      if (versao === undefined || abertas > 0 || alvo.id !== item.id || versao <= (alvo.versao ?? 0)) return false;
      alvo = { id: item.id, versao };
      return true;
    },
    separada: () => alvo.id !== item.id,
    vez: () => ultima,
    guardou: () => guardou,
    guardouTitulo: () => guardouTitulo,
    terminar: () => fila,
    segurar: () => {
      naTela = true;
      return () => {
        naTela = false;
        liberar();
      };
    },
  };
}

export async function juntarAoFim(id: number, html: string): Promise<void> {
  await esperarGravacoes();
  await api(`/api/anotacoes/${id}/juntar`, { method: "PUT", body: { conteudo: html }, umaVez: true });
  notaMudou();
}
