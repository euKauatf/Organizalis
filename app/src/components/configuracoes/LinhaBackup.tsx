import { useState } from "react";
import { DatabaseBackup } from "lucide-react";
import { Botao } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { descreverBackups, useBackupMudou, type Backup } from "../../lib/backup";
import { useCarregar } from "../../lib/hooks";
import { BotaoPastaBackups } from "./BotaoPastaBackups";
import { Linha } from "./Pecas";

interface ListaBackups {
  pasta: string;
  backups: Backup[];
}

const SEM_BACKUPS: ListaBackups = { pasta: "", backups: [] };

export function LinhaBackup() {
  const toast = useToast();
  const lista = useCarregar(() => api<ListaBackups>("/api/backup"), [], SEM_BACKUPS);
  useBackupMudou(lista.recarregar);
  const [fazendo, setFazendo] = useState(false);
  const { pasta, backups } = lista.dados;

  const fazer = async () => {
    setFazendo(true);
    try {
      await api<Backup>("/api/backup", { method: "POST", body: {} });
      toast("Backup pronto.");
      await lista.recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setFazendo(false);
    }
  };

  return (
    <Linha
      rotulo="Backup"
      dica={
        <>
          Copia compromissos, anotações, finanças, imagens e ajustes para uma pasta do computador. Só os rascunhos das
          notas rápidas ficam de fora.
          <span className="mt-2 block text-ink-2" aria-live="polite">
            {lista.erro ? (
              <>
                Não consegui ver os backups. Eles dependem do app desktop aberto e atualizado.{" "}
                <button
                  type="button"
                  onClick={lista.recarregar}
                  className="font-semibold text-accent-text underline underline-offset-2"
                >
                  Tentar de novo
                </button>
              </>
            ) : !lista.pronto ? (
              "Procurando o último backup…"
            ) : backups.length === 0 ? (
              "Nenhum backup feito por aqui ainda."
            ) : (
              descreverBackups(backups[0], backups.length)
            )}
          </span>
          {pasta && <span className="mt-1 block text-xs break-all">Pasta: {pasta}</span>}
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {backups.length > 0 && <BotaoPastaBackups />}
        <Botao variante="secundario" tamanho="sm" onClick={fazer} carregando={fazendo} disabled={!lista.pronto}>
          {!fazendo && <DatabaseBackup size={15} />} {fazendo ? "Fazendo backup…" : "Fazer backup"}
        </Botao>
      </div>
    </Linha>
  );
}
