import { enviarGuardados, textosGuardados } from "../components/anotacoes/guardados";
import { api, ApiError } from "./api";
import { enviarFotosDaHome, fotosPorEnviar } from "./fotosDaHome";
import { rascunhosComTexto } from "./rascunhos";
import { contaAberta, contaDoAparelho, CONTA_CHAVE, ehDeConta, noAparelho, type Conta } from "./conta";
import { ajustesPorEnviar, sincronizar } from "./sincronia";

const TEXTO = "organizalis-texto:";

export interface Aparelho {
  id: number;
  aparelho: string;
  criada_em: string;
  usada_em: string;
  atual: boolean;
}

/** Endereço da página sem o que a pessoa que saiu estava vendo. */
export function irParaOInicio() {
  window.location.replace("/");
}

function apagarChaves(sai: (chave: string) => boolean) {
  Object.keys(localStorage)
    .filter(sai)
    .forEach((chave) => localStorage.removeItem(chave));
}

async function apagarFotos(banco: string) {
  await new Promise<void>((pronto) => {
    const pedido = indexedDB.deleteDatabase(banco);
    pedido.onsuccess = () => pronto();
    pedido.onerror = () => pronto();
    // Outra aba ainda aberta: ela recarrega em seguida, e o navegador termina de apagar.
    pedido.onblocked = () => pronto();
  });
}

/** Passa a usar esta conta no aparelho. Das outras, só fica o texto que ainda não foi enviado. */
export async function abrirNoAparelho(conta: Conta) {
  const outras = new Set(
    Object.keys(localStorage).flatMap((chave) => {
      const id = Number(/^conta-(\d+):/.exec(chave)?.[1]);
      return id && id !== conta.id ? [id] : [];
    }),
  );
  apagarChaves((chave) => ehDeConta(chave) && !ehDeConta(chave, conta.id) && !chave.includes(TEXTO));
  localStorage.setItem(CONTA_CHAVE, JSON.stringify(conta));
  await Promise.all([...outras].map((id) => apagarFotos(`conta-${id}:organizalis-fotos`)));
}

export function atualizarConta(conta: Conta) {
  if (conta.id === contaDoAparelho()?.id) localStorage.setItem(CONTA_CHAVE, JSON.stringify(conta));
}

export async function limparAparelho() {
  const id = contaAberta?.id;
  const fotos = noAparelho("organizalis-fotos");
  // Sem a conta, esta página e as outras abas não gravam mais nada.
  localStorage.removeItem(CONTA_CHAVE);
  apagarChaves((chave) => ehDeConta(chave, id));
  sessionStorage.clear();
  await apagarFotos(fotos);
}

export interface SoAqui {
  textos: number;
  fotos: number;
  ajustes: number;
  rascunhos: number;
}

/** O que se perde se este aparelho for limpo agora. */
export function soNesteAparelho(): SoAqui {
  return {
    textos: textosGuardados().length,
    fotos: fotosPorEnviar(),
    ajustes: ajustesPorEnviar(),
    rascunhos: rascunhosComTexto().length,
  };
}

/** Tenta mandar o que falta antes de contar o que se perderia. */
export async function enviarTudo() {
  // A foto vai antes do ajuste que a cita.
  await Promise.allSettled([enviarGuardados(), enviarFotosDaHome().then(sincronizar)]);
}

export async function sairDaConta(depois: () => void = irParaOInicio) {
  try {
    await api("/api/conta/sair", { method: "POST", body: {} });
  } catch (e) {
    // Sessão que já tinha acabado: só falta limpar.
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
  }
  await limparAparelho();
  depois();
}
