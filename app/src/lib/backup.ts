import { useEffect } from "react";
import { estaNoDesktop } from "../components/notas-rapidas/desktop";
import { chamar } from "./conexao";
import { relativo } from "./format";
import { useCarregar } from "./hooks";

export interface SituacaoBackup {
  automatico: boolean;
  possivel: boolean;
  atrasado: boolean;
  dias: number | null;
  falha: string | null;
}

export interface Backup {
  nome: string;
  criado_em: string;
  tamanho: number;
}

export interface SituacaoBackupContas extends SituacaoBackup {
  configurado: boolean;
  destino: string | null;
  pasta: string;
  ultimo: Backup | null;
  guardados: number;
}

const DECIMAL = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function tamanhoLegivel(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${DECIMAL.format(mb)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function descreverBackup({ criado_em, tamanho }: Backup): string {
  return `${relativo(criado_em)} às ${criado_em.slice(11, 16)} (${tamanhoLegivel(tamanho)})`;
}

export function descreverBackups(ultimo: Backup, guardados: number): string {
  return `Último: ${descreverBackup(ultimo)}. ${guardados === 1 ? "1 backup guardado" : `${guardados} backups guardados`}.`;
}

export function abrirPastaDosBackups(): Promise<void> {
  return chamar<void>("abrir_pasta_dos_backups");
}

/** O endereço traz a senha: vai direto para o cofre do Windows e não fica na página. */
export function guardarLeitor(endereco: string): Promise<void> {
  return chamar<void>("guardar_leitor", { endereco });
}

export function esquecerLeitor(): Promise<void> {
  return chamar<void>("esquecer_leitor");
}

export function fazerBackupContas(): Promise<void> {
  return chamar<void>("fazer_backup_contas");
}

export function definirBackupAutomatico(ligado: boolean): Promise<void> {
  return chamar<void>("definir_backup_automatico", { ligado });
}

/** Avisa quando o app termina uma tentativa de backup automático. */
export function useBackupMudou(aoMudar: () => void) {
  useEffect(() => {
    if (!estaNoDesktop()) return;
    let vale = true;
    let parar: (() => void) | undefined;
    import("@tauri-apps/api/event")
      .then(({ listen }) => listen("backup-mudou", aoMudar))
      .then((fim) => {
        if (vale) parar = fim;
        else fim();
      })
      .catch(() => {});
    return () => {
      vale = false;
      parar?.();
    };
  }, [aoMudar]);
}

function useSituacao<T>(comando: string) {
  const situacao = useCarregar<T | null>(async () => (estaNoDesktop() ? chamar<T>(comando) : null), [comando], null, {
    aoVoltar: true,
  });
  useBackupMudou(situacao.recarregar);
  return situacao;
}

export function useSituacaoBackup() {
  return useSituacao<SituacaoBackup>("situacao_backup");
}

export function useSituacaoBackupContas() {
  return useSituacao<SituacaoBackupContas>("situacao_backup_contas");
}
