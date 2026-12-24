import { semEnviar, soltarDasNotas } from "../components/anotacoes/guardados";
import { guardarNoAparelho, ler } from "./armazenamento";
import { acertarModo, type Modo } from "./conta";
import { enviarTudo, irParaOInicio } from "./sessao";
import { esquecerAjustes, semAcertar } from "./sincronia";

const ESPERA_DO_ENVIO_MS = 8_000;
const DESTINO = "organizalis-destino";

export interface SituacaoConexao {
  instalado: boolean;
  configurada: boolean;
  destino: string | null;
  local: boolean;
  nuvem_guardada: string | null;
  problema: string | null;
}

export interface SituacaoConta {
  ligada: boolean;
  chave: string;
  tem_banco: boolean;
}

export type PassoNuvem = "destino" | "backup" | "envio" | "conferencia" | "troca";

export interface ResumoNuvem {
  compromissos: number;
  lancamentos: number;
  anotacoes: number;
  imagens: number;
  linhas: number;
  backup: string;
}

export type PedidoConexao = { tipo: "endereco"; endereco: string } | { tipo: "local"; senha: string } | { tipo: "nuvem" };

export async function chamar<T>(comando: string, dados?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    return await invoke<T>(comando, dados);
  } catch (erro) {
    throw new Error(typeof erro === "string" ? erro : "O app não respondeu. Feche e abra de novo.", { cause: erro });
  }
}

/** Lembra o último banco, para saber depois se a conexão nova é com outro. */
export async function lerSituacaoConexao(): Promise<SituacaoConexao> {
  const situacao = await chamar<SituacaoConexao>("situacao_conexao");
  if (situacao.destino) guardarNoAparelho(DESTINO, JSON.stringify(situacao.destino));
  return situacao;
}

export function lerSituacaoConta(): Promise<SituacaoConta> {
  return chamar<SituacaoConta>("situacao_conta");
}

function enviarComPrazo() {
  return Promise.race([enviarTudo(), new Promise((passou) => setTimeout(passou, ESPERA_DO_ENVIO_MS))]);
}

/** O que está guardado no aparelho em cada modo fica separado e espera a volta. */
export async function trocarModo(modo: Modo): Promise<void> {
  await enviarComPrazo();
  await chamar<void>(modo === "conta" ? "usar_conta" : "usar_banco");
  acertarModo(modo);
  irParaOInicio();
}

/** Antes de trocar, manda ao banco atual o que falta. O que sobrar não é gravado por cima do outro. */
export async function ligarAoBanco(pedido: PedidoConexao): Promise<void> {
  await enviarComPrazo();
  const antes = (await lerSituacaoConexao()).destino ?? ler<string | null>(DESTINO, null);
  await semEnviar(() =>
    semAcertar(async () => {
      await chamar<void>("ligar_ao_banco", { pedido });
      const { destino } = await lerSituacaoConexao();
      // Senha nova no mesmo banco: as notas e os ajustes continuam sendo os mesmos.
      if (antes !== null && destino === antes) return;
      soltarDasNotas();
      esquecerAjustes();
    }),
  );
}

export function levarParaNuvem(endereco: string): Promise<ResumoNuvem> {
  return chamar<ResumoNuvem>("levar_para_nuvem", { endereco });
}

export function copiarConexao(): Promise<void> {
  return chamar<void>("copiar_conexao");
}

export async function ouvirPassos(aoMudar: (passo: PassoNuvem) => void): Promise<() => void> {
  const { listen } = await import("@tauri-apps/api/event");
  return listen<PassoNuvem>("levar-para-nuvem", (e) => aoMudar(e.payload));
}
