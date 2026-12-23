export interface SituacaoConexao {
  instalado: boolean;
  configurada: boolean;
  destino: string | null;
  local: boolean;
  nuvem_guardada: string | null;
  problema: string | null;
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

export function lerSituacaoConexao(): Promise<SituacaoConexao> {
  return chamar<SituacaoConexao>("situacao_conexao");
}

export function ligarAoBanco(pedido: PedidoConexao): Promise<void> {
  return chamar<void>("ligar_ao_banco", { pedido });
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
