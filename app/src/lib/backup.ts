import { useEffect } from "react";
import { estaNoDesktop } from "../components/notas-rapidas/desktop";
import { chamar } from "./conexao";
import { useCarregar } from "./hooks";

export interface SituacaoBackup {
  automatico: boolean;
  possivel: boolean;
  atrasado: boolean;
  dias: number | null;
  falha: string | null;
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

export function useSituacaoBackup() {
  const situacao = useCarregar<SituacaoBackup | null>(
    async () => (estaNoDesktop() ? chamar<SituacaoBackup>("situacao_backup") : null),
    [],
    null,
    { aoVoltar: true },
  );
  useBackupMudou(situacao.recarregar);
  return situacao;
}
